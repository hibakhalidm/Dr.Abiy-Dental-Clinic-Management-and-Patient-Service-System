<?php
$user = require_role(['admin']);
$today = (new DateTimeImmutable('today', new DateTimeZone('Africa/Addis_Ababa')))->format('Y-m-d');
$summary = query_one('SELECT (SELECT COUNT(*) FROM users) AS users, (SELECT COUNT(*) FROM appointments WHERE appointment_date = ?) AS today_count, (SELECT COUNT(*) FROM appointments WHERE status = \'pending\') AS pending, (SELECT COALESCE(SUM(amount_paid),0) FROM payments) AS received', [$today]) ?? [];
?>
<div class="dashboard-head"><div><p class="eyebrow">CLINIC OPERATIONS</p><h1>Admin dashboard</h1><p>Welcome, <?= h($user['full_name']) ?>. Manage clinic data and review activity.</p></div><a class="btn btn-primary" href="?page=manage&amp;tab=services">Manage clinic data</a></div>
<div class="row g-3">
    <div class="col-md-3"><div class="stat-card"><span>Users</span><strong><?= h($summary['users'] ?? 0) ?></strong></div></div>
    <div class="col-md-3"><div class="stat-card"><span>Appointments today</span><strong><?= h($summary['today_count'] ?? 0) ?></strong></div></div>
    <div class="col-md-3"><div class="stat-card"><span>Pending requests</span><strong><?= h($summary['pending'] ?? 0) ?></strong></div></div>
    <div class="col-md-3"><div class="stat-card"><span>Received, ETB</span><strong><?= h(money($summary['received'] ?? 0)) ?></strong></div></div>
</div>
<div class="row g-3 mt-2">
    <div class="col-md-6"><a class="shortcut-card" href="?page=manage&amp;tab=users"><span>01</span><div><strong>User accounts</strong><small>Create staff accounts and update roles.</small></div><b>→</b></a></div>
    <div class="col-md-6"><a class="shortcut-card" href="?page=manage&amp;tab=dentists"><span>02</span><div><strong>Dentists and schedules</strong><small>Maintain dentist profiles and available slots.</small></div><b>→</b></a></div>
    <div class="col-md-6"><a class="shortcut-card" href="?page=manage&amp;tab=services"><span>03</span><div><strong>Dental services</strong><small>Update service descriptions and demonstration prices.</small></div><b>→</b></a></div>
    <div class="col-md-6"><a class="shortcut-card" href="?page=reports"><span>04</span><div><strong>Reports</strong><small>Review booking and payment summaries.</small></div><b>→</b></a></div>
</div>
