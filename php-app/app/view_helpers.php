<?php
declare(strict_types=1);

function appointment_page(array $user, int $pageNumber, string $search, string $status, string $sort): array
{
    $conditions = [];
    $values = [];
    if ($user['role'] === 'patient') {
        $conditions[] = 'a.patient_id = ?';
        $values[] = (int) $user['user_id'];
    } elseif ($user['role'] === 'dentist') {
        $conditions[] = 'd.user_id = ?';
        $values[] = (int) $user['user_id'];
    }
    if ($status !== '' && in_array($status, ['pending', 'confirmed', 'checked_in', 'completed', 'cancelled'], true)) {
        $conditions[] = 'a.status = ?';
        $values[] = $status;
    }
    if ($search !== '') {
        $conditions[] = '(u.full_name LIKE ? OR u.email LIKE ? OR s.service_name LIKE ? OR d.full_name LIKE ?)';
        $needle = '%' . $search . '%';
        array_push($values, $needle, $needle, $needle, $needle);
    }
    $where = $conditions ? ' WHERE ' . implode(' AND ', $conditions) : '';
    $count = db()->prepare('SELECT COUNT(*) FROM appointments a JOIN users u ON u.user_id = a.patient_id JOIN dentists d ON d.dentist_id = a.dentist_id JOIN services s ON s.service_id = a.service_id' . $where);
    $count->execute($values);
    $total = (int) $count->fetchColumn();
    $perPage = 10;
    $pages = max(1, (int) ceil($total / $perPage));
    $pageNumber = min(max(1, $pageNumber), $pages);
    $direction = $sort === 'oldest' ? 'ASC' : 'DESC';
    $offset = ($pageNumber - 1) * $perPage;
    $clinicalFields = in_array($user['role'], ['patient', 'dentist'], true) ? ', a.treatment_notes' : '';
    $query = db()->prepare("SELECT a.appointment_id, a.patient_id, a.dentist_id, a.service_id, a.appointment_date, a.appointment_time, a.status, u.full_name AS patient_name, d.full_name AS dentist_name, s.service_name, p.amount, p.amount_paid, p.status AS payment_status, p.checkout_amount, p.checkout_url, p.verified_at, q.queue_number, q.status AS queue_status{$clinicalFields} FROM appointments a JOIN users u ON u.user_id = a.patient_id JOIN dentists d ON d.dentist_id = a.dentist_id JOIN services s ON s.service_id = a.service_id LEFT JOIN payments p ON p.appointment_id = a.appointment_id LEFT JOIN queue q ON q.appointment_id = a.appointment_id{$where} ORDER BY a.appointment_date {$direction}, a.appointment_time {$direction}, a.appointment_id DESC LIMIT {$perPage} OFFSET {$offset}");
    $query->execute($values);
    return ['rows' => $query->fetchAll(), 'total' => $total, 'page' => $pageNumber, 'pages' => $pages];
}

function available_slots(int $days = 60): array
{
    $zone = new DateTimeZone('Africa/Addis_Ababa');
    $fromDate = new DateTimeImmutable('today', $zone);
    $from = $fromDate->format('Y-m-d');
    $to = (new DateTimeImmutable($from, new DateTimeZone('Africa/Addis_Ababa')))->modify('+' . $days . ' days')->format('Y-m-d');
    $nowTime = (new DateTimeImmutable('now', $zone))->format('H:i:s');
    $query = db()->prepare("SELECT s.schedule_id, s.work_date, s.start_time, s.end_time, d.full_name AS dentist_name FROM schedules s JOIN dentists d ON d.dentist_id = s.dentist_id WHERE s.active = 1 AND d.active = 1 AND s.work_date BETWEEN ? AND ? AND (s.work_date > ? OR s.start_time > ?) AND NOT EXISTS (SELECT 1 FROM appointments a WHERE a.schedule_id = s.schedule_id AND a.status <> 'cancelled') ORDER BY s.work_date, s.start_time LIMIT 250");
    $query->execute([$from, $to, $from, $nowTime]);
    return $query->fetchAll();
}

function query_one(string $sql, array $values = []): ?array
{
    $statement = db()->prepare($sql);
    $statement->execute($values);
    $row = $statement->fetch();
    return $row ?: null;
}

function query_all(string $sql, array $values = []): array
{
    $statement = db()->prepare($sql);
    $statement->execute($values);
    return $statement->fetchAll();
}

function page_link(string $page, int $number, array $extra = []): string
{
    return '?' . http_build_query(['page' => $page] + $extra + ['p' => $number]);
}

function appointment_filters(string $page): array
{
    $search = isset($_GET['q']) && is_string($_GET['q']) ? trim($_GET['q']) : '';
    $status = isset($_GET['status']) && is_string($_GET['status']) ? $_GET['status'] : '';
    $sort = isset($_GET['sort']) && is_string($_GET['sort']) ? $_GET['sort'] : 'newest';
    $number = filter_var($_GET['p'] ?? 1, FILTER_VALIDATE_INT);
    return [$search, $status, $sort, $number === false ? 1 : max(1, (int) $number)];
}
