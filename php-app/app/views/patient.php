<?php
$user = require_role(['patient']);
[$appointmentSearch, $appointmentStatus, $appointmentSort, $pageNumber] = appointment_filters('patient');
$appointmentData = appointment_page($user, $pageNumber, $appointmentSearch, $appointmentStatus, $appointmentSort);
$appointmentRows = $appointmentData['rows'];
$page = 'patient';
$services = query_all('SELECT service_id, service_name, description, price, duration_minutes FROM services WHERE active = 1 ORDER BY service_name');
$slots = available_slots();
$rescheduleId = filter_var($_GET['reschedule'] ?? null, FILTER_VALIDATE_INT);
$rescheduleAppointment = $rescheduleId ? query_one("SELECT appointment_id, status FROM appointments WHERE appointment_id = ? AND patient_id = ?", [(int) $rescheduleId, (int) $user['user_id']]) : null;
$rescheduleSlots = $rescheduleAppointment && in_array($rescheduleAppointment['status'], ['pending', 'confirmed'], true) ? $slots : [];
$stats = query_one("SELECT COUNT(*) AS total, SUM(status IN ('pending','confirmed')) AS upcoming FROM appointments WHERE patient_id = ?", [(int) $user['user_id']]) ?? ['total' => 0, 'upcoming' => 0];
$unpaid = query_one("SELECT COUNT(*) AS total FROM payments p JOIN appointments a ON a.appointment_id = p.appointment_id WHERE a.patient_id = ? AND p.status IN ('unpaid','partial')", [(int) $user['user_id']]);
?>
<div class="dashboard-head"><div><p class="eyebrow">PATIENT PORTAL</p><h1>Patient dashboard</h1><p>Hello, <?= h($user['full_name']) ?>. Manage your next visit here.</p></div><a class="btn btn-primary" href="#booking">Request an appointment</a></div>
<div class="row g-3">
    <div class="col-md-4"><div class="stat-card"><span>All appointments</span><strong><?= h($stats['total'] ?? 0) ?></strong></div></div>
    <div class="col-md-4"><div class="stat-card"><span>Upcoming requests</span><strong><?= h($stats['upcoming'] ?? 0) ?></strong></div></div>
    <div class="col-md-4"><div class="stat-card"><span>Open payments</span><strong><?= h($unpaid['total'] ?? 0) ?></strong></div></div>
</div>
<section class="content-card mt-4" id="booking">
    <div class="card-kicker">Book a visit</div><h2>Choose a service and time</h2>
    <?php if (!$services || !$slots): ?>
        <div class="empty-state">Appointments are not available right now. Please check again later or ask reception.</div>
    <?php else: ?>
        <form method="post" action="?page=patient" class="row g-3 needs-validation" novalidate>
            <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>"><input type="hidden" name="action" value="book_appointment">
            <div class="col-md-5"><label class="form-label" for="service-id">Service</label><select class="form-select" id="service-id" name="service_id" data-service-preview required><option value="">Choose a service</option><?php foreach ($services as $service): ?><option value="<?= h($service['service_id']) ?>" data-price="<?= h($service['price']) ?>"><?= h($service['service_name']) ?> · <?= h(money($service['price'])) ?> ETB</option><?php endforeach; ?></select><div class="invalid-feedback">Choose a service.</div></div>
            <div class="col-md-7"><label class="form-label" for="schedule-id">Appointment time</label><select class="form-select" id="schedule-id" name="schedule_id" required><option value="">Choose an available slot</option><?php foreach ($slots as $slot): ?><option value="<?= h($slot['schedule_id']) ?>"><?= h($slot['work_date']) ?> at <?= h(substr($slot['start_time'], 0, 5)) ?> · <?= h($slot['dentist_name']) ?></option><?php endforeach; ?></select><div class="invalid-feedback">Choose an available appointment time.</div></div>
            <div class="col-12 d-flex align-items-center justify-content-between flex-wrap gap-3"><div class="form-text" data-booking-preview>Choose a service to see its demonstration price.</div><button class="btn btn-success" type="submit">Request appointment</button></div>
        </form>
        <p class="small text-secondary mt-3 mb-0">Requests are confirmed by reception. Demo prices are not verified clinic fees.</p>
    <?php endif; ?>
</section>
<?php if ($rescheduleAppointment && $rescheduleSlots): ?>
<section class="content-card mt-4" id="reschedule"><div class="card-kicker">Appointment update</div><h2>Choose a new appointment time</h2><form method="post" action="?page=patient" class="row g-3"><input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>"><input type="hidden" name="action" value="reschedule_appointment"><input type="hidden" name="appointment_id" value="<?= h($rescheduleAppointment['appointment_id']) ?>"><div class="col-md-9"><label class="form-label" for="new-slot">Available time</label><select class="form-select" id="new-slot" name="schedule_id" required><?php foreach ($rescheduleSlots as $slot): ?><option value="<?= h($slot['schedule_id']) ?>"><?= h($slot['work_date']) ?> · <?= h(substr($slot['start_time'], 0, 5)) ?> · <?= h($slot['dentist_name']) ?></option><?php endforeach; ?></select></div><div class="col-md-3 d-flex align-items-end"><button class="btn btn-primary" type="submit">Save new time</button></div></form></section>
<?php elseif ($rescheduleAppointment): ?><div class="empty-state mt-3" id="reschedule">No alternative time is available right now.</div><?php endif; ?>
<section class="table-card" id="appointments">
    <div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3"><h2 class="mb-0">Your appointments</h2><span class="text-secondary small"><?= h($appointmentData['total']) ?> result(s)</span></div>
    <form class="filter-row" method="get"><input type="hidden" name="page" value="patient"><input class="form-control form-control-sm" name="q" value="<?= h($appointmentSearch) ?>" placeholder="Search dentist or service" aria-label="Search appointments"><select class="form-select form-select-sm" name="status"><option value="">All statuses</option><?php foreach (['pending','confirmed','checked_in','completed','cancelled'] as $value): ?><option value="<?= h($value) ?>" <?= $appointmentStatus === $value ? 'selected' : '' ?>><?= h(appointment_status_label($value)) ?></option><?php endforeach; ?></select><select class="form-select form-select-sm" name="sort"><option value="newest" <?= $appointmentSort !== 'oldest' ? 'selected' : '' ?>>Newest first</option><option value="oldest" <?= $appointmentSort === 'oldest' ? 'selected' : '' ?>>Oldest first</option></select><button class="btn btn-sm btn-primary" type="submit">Filter</button></form>
    <?php require __DIR__ . '/_appointment_table.php'; ?>
</section>
