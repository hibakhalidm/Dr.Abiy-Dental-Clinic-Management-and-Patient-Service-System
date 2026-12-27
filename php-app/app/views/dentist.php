<?php
$user = require_role(['dentist']);
[$appointmentSearch, $appointmentStatus, $appointmentSort, $pageNumber] = appointment_filters('dentist');
$appointmentData = appointment_page($user, $pageNumber, $appointmentSearch, $appointmentStatus, $appointmentSort);
$appointmentRows = $appointmentData['rows'];
$page = 'dentist';
$profile = query_one('SELECT dentist_id, full_name, specialization FROM dentists WHERE user_id = ? AND active = 1', [(int) $user['user_id']]);
$today = (new DateTimeImmutable('today', new DateTimeZone('Africa/Addis_Ababa')))->format('Y-m-d');
$todayCount = $profile ? query_one("SELECT COUNT(*) AS total FROM appointments WHERE dentist_id = ? AND appointment_date = ? AND status IN ('confirmed','checked_in')", [(int) $profile['dentist_id'], $today]) : ['total' => 0];
$completed = $profile ? query_one("SELECT COUNT(*) AS total FROM appointments WHERE dentist_id = ? AND status = 'completed'", [(int) $profile['dentist_id']]) : ['total' => 0];
?>
<div class="dashboard-head"><div><p class="eyebrow">DENTAL TEAM</p><h1>Dentist dashboard</h1><p><?= h($profile['specialization'] ?? 'Dentist profile not linked') ?> · <?= h($user['full_name']) ?></p></div></div>
<div class="row g-3"><div class="col-md-6"><div class="stat-card"><span>Visits in progress today</span><strong><?= h($todayCount['total'] ?? 0) ?></strong></div></div><div class="col-md-6"><div class="stat-card"><span>Completed visits</span><strong><?= h($completed['total'] ?? 0) ?></strong></div></div></div>
<section class="table-card"><div class="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3"><h2 class="mb-0">Assigned appointments and visit notes</h2><span class="text-secondary small"><?= h($appointmentData['total']) ?> result(s)</span></div>
    <form class="filter-row" method="get"><input type="hidden" name="page" value="dentist"><input class="form-control form-control-sm" name="q" value="<?= h($appointmentSearch) ?>" placeholder="Search patient or service"><select class="form-select form-select-sm" name="status"><option value="">All statuses</option><?php foreach (['pending','confirmed','checked_in','completed','cancelled'] as $value): ?><option value="<?= h($value) ?>" <?= $appointmentStatus === $value ? 'selected' : '' ?>><?= h(appointment_status_label($value)) ?></option><?php endforeach; ?></select><select class="form-select form-select-sm" name="sort"><option value="newest" <?= $appointmentSort !== 'oldest' ? 'selected' : '' ?>>Newest first</option><option value="oldest" <?= $appointmentSort === 'oldest' ? 'selected' : '' ?>>Oldest first</option></select><button class="btn btn-sm btn-primary" type="submit">Filter</button></form>
    <?php if (!$profile): ?><div class="empty-state">Ask an administrator to link this login to a dentist profile.</div><?php else: ?><?php require __DIR__ . '/_appointment_table.php'; ?><?php endif; ?>
</section>
