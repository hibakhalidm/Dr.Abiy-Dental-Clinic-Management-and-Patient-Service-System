<?php
declare(strict_types=1);

function require_post(): void
{
    if ($_SERVER['REQUEST_METHOD'] !== 'POST') throw new AppError('That action is not available.');
    require_csrf();
}

function integer_field(string $key, int $minimum = 1): int
{
    $value = filter_var($_POST[$key] ?? null, FILTER_VALIDATE_INT);
    if ($value === false || $value < $minimum) throw new AppError('Choose a valid option.');
    return (int) $value;
}

function iso_date(string $value): bool
{
    $date = DateTimeImmutable::createFromFormat('!Y-m-d', $value, new DateTimeZone('Africa/Addis_Ababa'));
    return $date !== false && $date->format('Y-m-d') === $value;
}

function create_appointment(PDO $pdo, int $patientId, int $serviceId, int $scheduleId, int $creatorId, string $initialStatus): int
{
    $pdo->beginTransaction();
    try {
        $slotQuery = $pdo->prepare('SELECT s.schedule_id, s.dentist_id, s.work_date, s.start_time, s.end_time FROM schedules s JOIN dentists d ON d.dentist_id = s.dentist_id WHERE s.schedule_id = ? AND s.active = 1 AND d.active = 1 FOR UPDATE');
        $slotQuery->execute([$scheduleId]);
        $slot = $slotQuery->fetch();
        if (!$slot) throw new AppError('That appointment time is no longer available. Refresh the list and choose another time.');

        $serviceQuery = $pdo->prepare('SELECT service_id, price FROM services WHERE service_id = ? AND active = 1 FOR UPDATE');
        $serviceQuery->execute([$serviceId]);
        $service = $serviceQuery->fetch();
        if (!$service) throw new AppError('Choose an active dental service.');

        $zone = new DateTimeZone('Africa/Addis_Ababa');
        $appointmentDate = new DateTimeImmutable($slot['work_date'], $zone);
        $today = new DateTimeImmutable('today', $zone);
        if ($appointmentDate < $today || $appointmentDate > $today->modify('+60 days')) {
            throw new AppError('Appointments can be booked from today through the next 60 days.');
        }
        if ($appointmentDate->format('Y-m-d') === $today->format('Y-m-d') && $slot['start_time'] <= (new DateTimeImmutable('now', $zone))->format('H:i:s')) {
            throw new AppError('That time has already passed. Choose a later appointment slot.');
        }
        $conflict = $pdo->prepare("SELECT appointment_id FROM appointments WHERE schedule_id = ? AND status <> 'cancelled' LIMIT 1");
        $conflict->execute([$scheduleId]);
        if ($conflict->fetch()) throw new AppError('That appointment time was just booked. Choose another time.');

        $insert = $pdo->prepare('INSERT INTO appointments (patient_id, dentist_id, service_id, schedule_id, appointment_date, appointment_time, status, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)');
        $insert->execute([$patientId, $slot['dentist_id'], $service['service_id'], $scheduleId, $slot['work_date'], $slot['start_time'], $initialStatus, $creatorId]);
        $appointmentId = (int) $pdo->lastInsertId();
        $payment = $pdo->prepare('INSERT INTO payments (appointment_id, amount, status) VALUES (?, ?, \'unpaid\')');
        $payment->execute([$appointmentId, $service['price']]);
        $pdo->commit();
        return $appointmentId;
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        if ($error instanceof AppError) throw $error;
        if ($error instanceof PDOException && $error->getCode() === '23000') throw new AppError('That appointment time is already booked. Choose another time.');
        throw $error;
    }
}

function patient_id_for_booking(array $user): int
{
    if ($user['role'] === 'patient') return (int) $user['user_id'];
    $email = strtolower(post_string('patient_email', 190));
    if (!filter_var($email, FILTER_VALIDATE_EMAIL)) throw new AppError('Enter the patient account email address.');
    $query = db()->prepare("SELECT user_id FROM users WHERE email = ? AND role = 'patient' AND active = 1");
    $query->execute([$email]);
    $patientId = $query->fetchColumn();
    if (!$patientId) throw new AppError('No active patient account was found for that email.');
    return (int) $patientId;
}

function handle_post(string $page): never
{
    require_post();
    $action = post_string('action', 40);
    $user = current_user();
    $pdo = null;

    if ($action === 'login') {
        $email = strtolower(post_string('email', 190));
        $password = post_string('password', 200);
        $query = db()->prepare('SELECT user_id, password_hash, role, active FROM users WHERE email = ? LIMIT 1');
        $query->execute([$email]);
        $account = $query->fetch();
        if (!$account || !(int) $account['active'] || !password_verify($password, $account['password_hash'])) {
            throw new AppError('Email or password is incorrect.');
        }
        session_regenerate_id(true);
        $_SESSION['user_id'] = (int) $account['user_id'];
        $_SESSION['last_activity'] = time();
        unset($_SESSION['csrf_token']);
        flash('Welcome back.');
        go(role_home((string) $account['role']));
    }

    if ($action === 'register') {
        $name = post_string('full_name', 120);
        $email = strtolower(post_string('email', 190));
        $phone = post_string('phone', 30);
        $password = post_string('password', 200);
        if (text_length($name) < 2) throw new AppError('Enter your full name.');
        if (!filter_var($email, FILTER_VALIDATE_EMAIL)) throw new AppError('Enter a valid email address.');
        if (text_length($password) < 10) throw new AppError('Use a password with at least 10 characters.');
        if ($phone !== '' && !preg_match('/^\+?[0-9\s()-]{7,30}$/', $phone)) throw new AppError('Enter a valid phone number.');
        try {
            $query = db()->prepare("INSERT INTO users (full_name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, 'patient')");
            $query->execute([$name, $email, $phone ?: null, password_hash($password, PASSWORD_DEFAULT)]);
        } catch (PDOException $error) {
            if ($error->getCode() === '23000') throw new AppError('An account with that email or phone already exists.');
            throw $error;
        }
        session_regenerate_id(true);
        $_SESSION['user_id'] = (int) db()->lastInsertId();
        $_SESSION['last_activity'] = time();
        unset($_SESSION['csrf_token']);
        flash('Your patient account is ready.');
        go('patient');
    }

    if ($action === 'logout') {
        $_SESSION = [];
        session_regenerate_id(true);
        flash('You have logged out.');
        go('login');
    }

    if (!$user) throw new AppError('Please sign in to continue.', 'warning');
    $pdo = db();

    if ($action === 'book_appointment') {
        if (!in_array($user['role'], ['patient', 'receptionist', 'admin'], true)) throw new AppError('You do not have permission to book appointments.');
        $patientId = patient_id_for_booking($user);
        $serviceId = integer_field('service_id');
        $scheduleId = integer_field('schedule_id');
        $status = $user['role'] === 'patient' ? 'pending' : 'confirmed';
        create_appointment($pdo, $patientId, $serviceId, $scheduleId, (int) $user['user_id'], $status);
        flash($status === 'pending' ? 'Appointment request sent to reception.' : 'Appointment booked and confirmed.');
        go($user['role'] === 'patient' ? 'patient' : 'reception');
    }

    if ($action === 'cancel_appointment') {
        $id = integer_field('appointment_id');
        $query = $pdo->prepare('SELECT patient_id, status FROM appointments WHERE appointment_id = ? FOR UPDATE');
        $pdo->beginTransaction();
        try {
            $query->execute([$id]);
            $appointment = $query->fetch();
            $isStaff = in_array($user['role'], ['receptionist', 'admin'], true);
            if (!$appointment || (!$isStaff && (int) $appointment['patient_id'] !== (int) $user['user_id'])) throw new AppError('That appointment was not found.');
            if (!in_array($appointment['status'], ['pending', 'confirmed'], true)) throw new AppError('Only pending or confirmed appointments can be cancelled.');
            $update = $pdo->prepare("UPDATE appointments SET status = 'cancelled', schedule_id = NULL WHERE appointment_id = ?");
            $update->execute([$id]);
            $pdo->commit();
        } catch (Throwable $error) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            throw $error;
        }
        flash('Appointment cancelled. Its time is available again.');
        go($user['role'] === 'patient' ? 'patient' : 'reception');
    }

    if ($action === 'reschedule_appointment') {
        require_role(['patient']);
        $id = integer_field('appointment_id');
        $newScheduleId = integer_field('schedule_id');
        $pdo->beginTransaction();
        try {
            $appointmentQuery = $pdo->prepare("SELECT appointment_id, status FROM appointments WHERE appointment_id = ? AND patient_id = ? FOR UPDATE");
            $appointmentQuery->execute([$id, $user['user_id']]);
            $appointment = $appointmentQuery->fetch();
            if (!$appointment || !in_array($appointment['status'], ['pending', 'confirmed'], true)) throw new AppError('Only your pending or confirmed appointments can be rescheduled.');
            $slotQuery = $pdo->prepare('SELECT s.schedule_id, s.dentist_id, s.work_date, s.start_time FROM schedules s JOIN dentists d ON d.dentist_id = s.dentist_id WHERE s.schedule_id = ? AND s.active = 1 AND d.active = 1 FOR UPDATE');
            $slotQuery->execute([$newScheduleId]);
            $slot = $slotQuery->fetch();
            if (!$slot) throw new AppError('That appointment time is no longer available. Choose another slot.');
            $zone = new DateTimeZone('Africa/Addis_Ababa');
            $date = new DateTimeImmutable($slot['work_date'], $zone);
            $today = new DateTimeImmutable('today', $zone);
            if ($date < $today || $date > $today->modify('+60 days') || ($date->format('Y-m-d') === $today->format('Y-m-d') && $slot['start_time'] <= (new DateTimeImmutable('now', $zone))->format('H:i:s'))) {
                throw new AppError('Choose an appointment time from now through the next 60 days.');
            }
            $update = $pdo->prepare('UPDATE appointments SET schedule_id = ?, dentist_id = ?, appointment_date = ?, appointment_time = ? WHERE appointment_id = ?');
            $update->execute([$newScheduleId, $slot['dentist_id'], $slot['work_date'], $slot['start_time'], $id]);
            $pdo->commit();
        } catch (Throwable $error) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            if ($error instanceof PDOException && $error->getCode() === '23000') throw new AppError('That appointment time was just booked. Choose another time.');
            throw $error;
        }
        flash('Appointment time updated.');
        go('patient');
    }

    if ($action === 'review_appointment') {
        require_role(['receptionist', 'admin']);
        $id = integer_field('appointment_id');
        $decision = post_string('decision', 20);
        if ($decision === 'confirm') {
            $query = $pdo->prepare("SELECT appointment_date, appointment_time FROM appointments WHERE appointment_id = ? AND status = 'pending'");
            $query->execute([$id]);
            $appointment = $query->fetch();
            if (!$appointment) throw new AppError('That request is no longer pending.');
            $zone = new DateTimeZone('Africa/Addis_Ababa');
            $scheduledAt = new DateTimeImmutable($appointment['appointment_date'] . ' ' . $appointment['appointment_time'], $zone);
            if ($scheduledAt <= new DateTimeImmutable('now', $zone)) throw new AppError('That appointment time has passed and can no longer be confirmed.');
            $query = $pdo->prepare("UPDATE appointments SET status = 'confirmed' WHERE appointment_id = ? AND status = 'pending'");
            $query->execute([$id]);
            if (!$query->rowCount()) throw new AppError('That request is no longer pending.');
            flash('Appointment confirmed.');
        } elseif ($decision === 'cancel') {
            $query = $pdo->prepare("UPDATE appointments SET status = 'cancelled', schedule_id = NULL WHERE appointment_id = ? AND status = 'pending'");
            $query->execute([$id]);
            if (!$query->rowCount()) throw new AppError('That request is no longer pending.');
            flash('Appointment request declined.');
        } else {
            throw new AppError('Choose a valid appointment action.');
        }
        go('reception');
    }

    if ($action === 'check_in') {
        require_role(['receptionist', 'admin']);
        $id = integer_field('appointment_id');
        $pdo->beginTransaction();
        try {
            $query = $pdo->prepare('SELECT appointment_id, appointment_date, status FROM appointments WHERE appointment_id = ? FOR UPDATE');
            $query->execute([$id]);
            $appointment = $query->fetch();
            if (!$appointment || $appointment['status'] !== 'confirmed') throw new AppError('Only confirmed appointments can be checked in.');
            $today = (new DateTimeImmutable('today', new DateTimeZone('Africa/Addis_Ababa')))->format('Y-m-d');
            if ($appointment['appointment_date'] !== $today) throw new AppError('Patients can be checked in on their scheduled appointment date.');
            $counter = $pdo->prepare('INSERT INTO queue_counters (queue_date, last_number) VALUES (?, 0) ON DUPLICATE KEY UPDATE last_number = last_number');
            $counter->execute([$appointment['appointment_date']]);
            $lock = $pdo->prepare('SELECT last_number FROM queue_counters WHERE queue_date = ? FOR UPDATE');
            $lock->execute([$appointment['appointment_date']]);
            $number = (int) $lock->fetchColumn() + 1;
            $advance = $pdo->prepare('UPDATE queue_counters SET last_number = ? WHERE queue_date = ?');
            $advance->execute([$number, $appointment['appointment_date']]);
            $insert = $pdo->prepare("INSERT INTO queue (appointment_id, queue_number, queue_date, status) VALUES (?, ?, ?, 'waiting')");
            $insert->execute([$id, $number, $appointment['appointment_date']]);
            $update = $pdo->prepare("UPDATE appointments SET status = 'checked_in' WHERE appointment_id = ?");
            $update->execute([$id]);
            $pdo->commit();
        } catch (Throwable $error) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            if ($error instanceof PDOException && $error->getCode() === '23000') throw new AppError('This appointment is already checked in.');
            throw $error;
        }
        flash('Patient checked in and added to the queue.');
        go('reception');
    }

    if ($action === 'queue_update') {
        require_role(['receptionist', 'dentist', 'admin']);
        $id = integer_field('queue_id');
        $status = post_string('status', 20);
        if (!in_array($status, ['waiting', 'called', 'with_dentist', 'skipped'], true)) throw new AppError('Choose a valid queue status.');
        if ($user['role'] === 'dentist') {
            $access = $pdo->prepare('SELECT q.queue_id FROM queue q JOIN appointments a ON a.appointment_id = q.appointment_id JOIN dentists d ON d.dentist_id = a.dentist_id WHERE q.queue_id = ? AND d.user_id = ?');
            $access->execute([$id, $user['user_id']]);
            if (!$access->fetchColumn()) throw new AppError('That queue entry is not assigned to your dentist profile.');
            $query = $pdo->prepare('UPDATE queue q JOIN appointments a ON a.appointment_id = q.appointment_id JOIN dentists d ON d.dentist_id = a.dentist_id SET q.status = ? WHERE q.queue_id = ? AND d.user_id = ?');
            $query->execute([$status, $id, $user['user_id']]);
        } else {
            $query = $pdo->prepare('UPDATE queue SET status = ? WHERE queue_id = ?');
            $query->execute([$status, $id]);
        }
        flash('Queue status updated.');
        go($user['role'] === 'dentist' ? 'dentist' : 'reception');
    }

    if ($action === 'complete_visit') {
        require_role(['dentist']);
        $id = integer_field('appointment_id');
        $notes = post_string('treatment_notes', 4000);
        if (text_length($notes) < 3) throw new AppError('Add a short treatment note before completing the visit.');
        $pdo->beginTransaction();
        try {
            $query = $pdo->prepare("UPDATE appointments a JOIN dentists d ON d.dentist_id = a.dentist_id SET a.status = 'completed', a.treatment_notes = ? WHERE a.appointment_id = ? AND a.status = 'checked_in' AND d.user_id = ?");
            $query->execute([$notes, $id, $user['user_id']]);
            if (!$query->rowCount()) throw new AppError('That checked-in appointment was not assigned to your dentist profile.');
            $queue = $pdo->prepare("UPDATE queue SET status = 'completed' WHERE appointment_id = ?");
            $queue->execute([$id]);
            $pdo->commit();
        } catch (Throwable $error) {
            if ($pdo->inTransaction()) $pdo->rollBack();
            throw $error;
        }
        flash('Visit completed and treatment note saved.');
        go('dentist');
    }

    if ($action === 'update_payment') {
        require_role(['cashier', 'admin']);
        $id = integer_field('payment_id');
        $paid = filter_var(post_string('amount_paid', 30), FILTER_VALIDATE_FLOAT);
        $method = post_string('method', 30);
        if ($paid === false || $paid < 0) throw new AppError('Enter a valid amount paid.');
        if (!in_array($method, ['cash', 'bank_transfer'], true)) throw new AppError('Choose cash or bank transfer for a manual payment.');
        $query = $pdo->prepare('SELECT amount FROM payments WHERE payment_id = ?');
        $query->execute([$id]);
        $amount = $query->fetchColumn();
        if ($amount === false || (float) $paid > (float) $amount) throw new AppError('The paid amount cannot be greater than the invoice total.');
        $paid = round((float) $paid, 2);
        $status = $paid <= 0 ? 'unpaid' : ($paid >= (float) $amount ? 'paid' : 'partial');
        $update = $pdo->prepare('UPDATE payments SET amount_paid = ?, method = ?, status = ?, updated_by = ? WHERE payment_id = ?');
        $update->execute([number_format($paid, 2, '.', ''), $method, $status, $user['user_id'], $id]);
        flash('Payment record updated.');
        go('cashier');
    }

    if ($action === 'create_chapa_checkout') {
        require_role(['cashier', 'admin']);
        $id = integer_field('payment_id');
        create_chapa_checkout($id);
        flash('Chapa payment link is ready. The patient can open it from their dashboard.');
        go('cashier');
    }

    if ($action === 'service_save' || $action === 'service_delete') {
        require_role(['admin']);
        if ($action === 'service_delete') {
            $id = integer_field('service_id');
            $used = $pdo->prepare('SELECT COUNT(*) FROM appointments WHERE service_id = ?');
            $used->execute([$id]);
            if ((int) $used->fetchColumn() > 0) {
                $query = $pdo->prepare('UPDATE services SET active = 0 WHERE service_id = ?');
                $query->execute([$id]);
                flash('Service deactivated because appointment history uses it.');
            } else {
                $query = $pdo->prepare('DELETE FROM services WHERE service_id = ?');
                $query->execute([$id]);
                flash('Service deleted.');
            }
            go('manage', ['tab' => 'services']);
        }
        $id = isset($_POST['service_id']) && $_POST['service_id'] !== '' ? integer_field('service_id') : null;
        $name = post_string('service_name', 120);
        $description = post_string('description', 500);
        $price = filter_var(post_string('price', 30), FILTER_VALIDATE_FLOAT);
        $duration = filter_var($_POST['duration_minutes'] ?? null, FILTER_VALIDATE_INT);
        if (text_length($name) < 2 || $price === false || $price < 0 || $duration === false || $duration < 10 || $duration > 240) throw new AppError('Enter a service name, non-negative price, and duration from 10 to 240 minutes.');
        if ($id) {
            $query = $pdo->prepare('UPDATE services SET service_name = ?, description = ?, price = ?, duration_minutes = ?, active = 1 WHERE service_id = ?');
            $query->execute([$name, $description, number_format((float) $price, 2, '.', ''), $duration, $id]);
        } else {
            $query = $pdo->prepare('INSERT INTO services (service_name, description, price, duration_minutes) VALUES (?, ?, ?, ?)');
            $query->execute([$name, $description, number_format((float) $price, 2, '.', ''), $duration]);
        }
        flash('Service saved.');
        go('manage', ['tab' => 'services']);
    }

    if ($action === 'dentist_save' || $action === 'dentist_delete') {
        require_role(['admin']);
        if ($action === 'dentist_delete') {
            $id = integer_field('dentist_id');
            $used = $pdo->prepare('SELECT (SELECT COUNT(*) FROM appointments WHERE dentist_id = ?) + (SELECT COUNT(*) FROM schedules WHERE dentist_id = ?)');
            $used->execute([$id, $id]);
            if ((int) $used->fetchColumn() > 0) {
                $query = $pdo->prepare('UPDATE dentists SET active = 0 WHERE dentist_id = ?');
                $query->execute([$id]);
                flash('Dentist profile deactivated because appointment or schedule history uses it.');
            } else {
                $query = $pdo->prepare('DELETE FROM dentists WHERE dentist_id = ?');
                $query->execute([$id]);
                flash('Dentist profile deleted.');
            }
            go('manage', ['tab' => 'dentists']);
        }
        $id = isset($_POST['dentist_id']) && $_POST['dentist_id'] !== '' ? integer_field('dentist_id') : null;
        $name = post_string('full_name', 120);
        $specialization = post_string('specialization', 120);
        $phone = post_string('phone', 30);
        $email = strtolower(post_string('user_email', 190));
        if (text_length($name) < 2 || text_length($specialization) < 2) throw new AppError('Enter the dentist name and specialization.');
        $userId = null;
        if ($email !== '') {
            $query = $pdo->prepare("SELECT user_id FROM users WHERE email = ? AND role = 'dentist' AND active = 1");
            $query->execute([$email]);
            $userId = $query->fetchColumn();
            if (!$userId) throw new AppError('The linked email must belong to an active dentist account. Create the account first in Users.');
        }
        if ($id) {
            $query = $pdo->prepare('UPDATE dentists SET user_id = ?, full_name = ?, specialization = ?, phone = ?, active = 1 WHERE dentist_id = ?');
            $query->execute([$userId ?: null, $name, $specialization, $phone ?: null, $id]);
        } else {
            $query = $pdo->prepare('INSERT INTO dentists (user_id, full_name, specialization, phone) VALUES (?, ?, ?, ?)');
            $query->execute([$userId ?: null, $name, $specialization, $phone ?: null]);
        }
        flash('Dentist profile saved.');
        go('manage', ['tab' => 'dentists']);
    }

    if ($action === 'schedule_save' || $action === 'schedule_delete') {
        require_role(['admin']);
        if ($action === 'schedule_delete') {
            $id = integer_field('schedule_id');
            $used = $pdo->prepare('SELECT COUNT(*) FROM appointments WHERE schedule_id = ?');
            $used->execute([$id]);
            if ((int) $used->fetchColumn() > 0) {
                $query = $pdo->prepare('UPDATE schedules SET active = 0 WHERE schedule_id = ?');
                $query->execute([$id]);
                flash('Schedule deactivated. Existing appointment history was kept.');
            } else {
                $query = $pdo->prepare('DELETE FROM schedules WHERE schedule_id = ?');
                $query->execute([$id]);
                flash('Schedule time deleted.');
            }
            go('manage', ['tab' => 'schedules']);
        }
        $id = isset($_POST['schedule_id']) && $_POST['schedule_id'] !== '' ? integer_field('schedule_id') : null;
        $dentistId = integer_field('dentist_id');
        $date = post_string('work_date', 10);
        $start = post_string('start_time', 8);
        $end = post_string('end_time', 8);
        $zone = new DateTimeZone('Africa/Addis_Ababa');
        $today = new DateTimeImmutable('today', $zone);
        if (!iso_date($date) || $date < $today->format('Y-m-d')) throw new AppError('Choose a valid schedule date today or later.');
        if (!preg_match('/^\d{2}:\d{2}$/', $start) || !preg_match('/^\d{2}:\d{2}$/', $end) || $end <= $start) throw new AppError('Choose a valid start and end time.');
        if ($date === $today->format('Y-m-d') && $start <= (new DateTimeImmutable('now', $zone))->format('H:i')) throw new AppError('Choose a start time later than the current time.');
        $dentist = $pdo->prepare('SELECT dentist_id FROM dentists WHERE dentist_id = ? AND active = 1');
        $dentist->execute([$dentistId]);
        if (!$dentist->fetchColumn()) throw new AppError('Choose an active dentist.');
        $overlapSql = 'SELECT schedule_id FROM schedules WHERE dentist_id = ? AND work_date = ? AND active = 1 AND (? < end_time AND ? > start_time)';
        $overlapValues = [$dentistId, $date, $start, $end];
        if ($id) {
            $overlapSql .= ' AND schedule_id <> ?';
            $overlapValues[] = $id;
        }
        $overlapSql .= ' LIMIT 1';
        $overlap = $pdo->prepare($overlapSql);
        $overlap->execute($overlapValues);
        if ($overlap->fetch()) throw new AppError('That time overlaps another active schedule for this dentist.');
        if ($id) {
            $used = $pdo->prepare('SELECT COUNT(*) FROM appointments WHERE schedule_id = ?');
            $used->execute([$id]);
            if ((int) $used->fetchColumn() > 0) throw new AppError('A schedule with an appointment cannot be changed. Add a new time instead.');
            $query = $pdo->prepare('UPDATE schedules SET dentist_id = ?, work_date = ?, start_time = ?, end_time = ?, active = 1 WHERE schedule_id = ?');
            $query->execute([$dentistId, $date, $start . ':00', $end . ':00', $id]);
        } else {
            $query = $pdo->prepare('INSERT INTO schedules (dentist_id, work_date, start_time, end_time) VALUES (?, ?, ?, ?)');
            $query->execute([$dentistId, $date, $start . ':00', $end . ':00']);
        }
        flash('Dentist schedule saved.');
        go('manage', ['tab' => 'schedules']);
    }

    if ($action === 'user_save' || $action === 'user_toggle') {
        require_role(['admin']);
        if ($action === 'user_toggle') {
            $id = integer_field('user_id');
            if ($id === (int) $user['user_id']) throw new AppError('You cannot deactivate your own administrator account.');
            $query = $pdo->prepare('UPDATE users SET active = 1 - active WHERE user_id = ?');
            $query->execute([$id]);
            flash('User access status changed.');
            go('manage', ['tab' => 'users']);
        }
        $id = isset($_POST['user_id']) && $_POST['user_id'] !== '' ? integer_field('user_id') : null;
        $name = post_string('full_name', 120);
        $email = strtolower(post_string('email', 190));
        $phone = post_string('phone', 30);
        $role = post_string('role', 20);
        $password = post_string('password', 200);
        if (text_length($name) < 2 || !filter_var($email, FILTER_VALIDATE_EMAIL)) throw new AppError('Enter a valid name and email address.');
        if (!in_array($role, ['patient', 'receptionist', 'dentist', 'cashier', 'admin'], true)) throw new AppError('Choose a valid user role.');
        if ($id) {
            if ($password !== '' && text_length($password) < 10) throw new AppError('Use a password with at least 10 characters.');
            $query = $pdo->prepare('UPDATE users SET full_name = ?, email = ?, phone = ?, role = ? WHERE user_id = ?');
            $query->execute([$name, $email, $phone ?: null, $role, $id]);
            if ($password !== '') {
                $update = $pdo->prepare('UPDATE users SET password_hash = ? WHERE user_id = ?');
                $update->execute([password_hash($password, PASSWORD_DEFAULT), $id]);
            }
        } else {
            if (text_length($password) < 10) throw new AppError('Use a password with at least 10 characters.');
            $query = $pdo->prepare('INSERT INTO users (full_name, email, phone, password_hash, role) VALUES (?, ?, ?, ?, ?)');
            $query->execute([$name, $email, $phone ?: null, password_hash($password, PASSWORD_DEFAULT), $role]);
        }
        flash('User account saved.');
        go('manage', ['tab' => 'users']);
    }

    throw new AppError('That form action is not available.');
}
