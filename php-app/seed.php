<?php
declare(strict_types=1);

require __DIR__ . '/app/bootstrap.php';

try {
    $pdo = db();
    $passwordHash = password_hash('DrAbiyDemo!2026', PASSWORD_DEFAULT);
    $users = [
        ['Demo Patient One', 'patient@drabiy.demo', 'PATIENT'],
        ['Demo Reception Staff', 'reception@drabiy.demo', 'RECEPTIONIST'],
        ['Demo Dentist One', 'dentist@drabiy.demo', 'DENTIST'],
        ['Demo Cashier Staff', 'cashier@drabiy.demo', 'CASHIER'],
        ['Demo Administrator', 'admin@drabiy.demo', 'ADMIN'],
    ];
    $insertUser = $pdo->prepare('INSERT IGNORE INTO users (full_name, email, password_hash, role) VALUES (?, ?, ?, ?)');
    foreach ($users as [$name, $email, $role]) $insertUser->execute([$name, $email, $passwordHash, strtolower($role)]);

    $dentistUserQuery = $pdo->prepare('SELECT user_id FROM users WHERE email = ?');
    $dentistUserQuery->execute(['dentist@drabiy.demo']);
    $dentistUser = $dentistUserQuery->fetchColumn();
    $insertDentist = $pdo->prepare('INSERT INTO dentists (user_id, full_name, specialization, phone) SELECT ?, ?, ?, NULL WHERE NOT EXISTS (SELECT 1 FROM dentists WHERE user_id = ?)');
    $insertDentist->execute([$dentistUser, 'Dr. Demo Dentist', 'General dentistry', $dentistUser]);
    $dentistIdQuery = $pdo->prepare('SELECT dentist_id FROM dentists WHERE user_id = ?');
    $dentistIdQuery->execute([(int) $dentistUser]);
    $dentistId = (int) $dentistIdQuery->fetchColumn();

    $services = [
        ['Consultation', 'Dental check-up and advice', 300.00, 30],
        ['Cleaning', 'Scaling and polishing', 800.00, 45],
        ['Filling', 'Tooth filling', 1200.00, 45],
        ['Whitening', 'Sample cosmetic service', 1500.00, 60],
    ];
    $insertService = $pdo->prepare('INSERT IGNORE INTO services (service_name, description, price, duration_minutes) VALUES (?, ?, ?, ?)');
    foreach ($services as $service) $insertService->execute($service);

    $slot = $pdo->prepare('INSERT IGNORE INTO schedules (dentist_id, work_date, start_time, end_time) VALUES (?, ?, ?, ?)');
    $today = new DateTimeImmutable('today', new DateTimeZone('Africa/Addis_Ababa'));
    $times = ['08:30:00', '09:30:00', '10:30:00', '13:30:00', '14:30:00', '15:30:00'];
    for ($offset = 1; $offset <= 30; $offset++) {
        $date = $today->modify('+' . $offset . ' days');
        if ((int) $date->format('N') > 5) continue;
        foreach ($times as $time) {
            $end = (new DateTimeImmutable($date->format('Y-m-d') . ' ' . $time, new DateTimeZone('Africa/Addis_Ababa')))->modify('+30 minutes')->format('H:i:s');
            $slot->execute([$dentistId, $date->format('Y-m-d'), $time, $end]);
        }
    }

    echo "Demo data is ready. All demo accounts use DrAbiyDemo!2026.\n";
} catch (Throwable $error) {
    error_log('Dental clinic seeding failed: ' . $error->getMessage());
    fwrite(STDERR, "Could not seed the demo database. Check the database connection and error log.\n");
    exit(1);
}
