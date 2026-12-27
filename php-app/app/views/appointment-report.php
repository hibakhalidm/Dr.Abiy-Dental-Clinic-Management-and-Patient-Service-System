<?php
$user = require_role(['admin', 'cashier']);
$zone = new DateTimeZone('Africa/Addis_Ababa');
$today = new DateTimeImmutable('today', $zone);
$from = isset($_GET['from']) && is_string($_GET['from']) && iso_date($_GET['from']) ? $_GET['from'] : $today->modify('first day of this month')->format('Y-m-d');
$to = isset($_GET['to']) && is_string($_GET['to']) && iso_date($_GET['to']) ? $_GET['to'] : $today->format('Y-m-d');
if ($from > $to) [$from, $to] = [$to, $from];
$byStatus = query_all('SELECT status, COUNT(*) AS total FROM appointments WHERE appointment_date BETWEEN ? AND ? GROUP BY status ORDER BY status', [$from, $to]);
$byMonth = query_all('SELECT DATE_FORMAT(appointment_date, \'%Y-%m\') AS month_key, status, COUNT(*) AS total FROM appointments WHERE appointment_date BETWEEN ? AND ? GROUP BY DATE_FORMAT(appointment_date, \'%Y-%m\'), status ORDER BY month_key DESC, status', [$from, $to]);
?>
<div class="dashboard-head"><div><p class="eyebrow">SUMMARY REPORT 01</p><h1>Appointment report</h1><p>Counts by appointment status and month.</p></div><a class="btn btn-outline-secondary" href="?page=reports">All reports</a></div>
<form class="content-card report-filter row g-3 align-items-end" method="get"><input type="hidden" name="page" value="appointment-report"><div class="col-sm-5 col-md-4"><label class="form-label" for="appointment-from">From date</label><input class="form-control" id="appointment-from" type="date" name="from" value="<?= h($from) ?>"></div><div class="col-sm-5 col-md-4"><label class="form-label" for="appointment-to">To date</label><input class="form-control" id="appointment-to" type="date" name="to" value="<?= h($to) ?>"></div><div class="col-sm-2"><button class="btn btn-primary" type="submit">Apply</button></div></form>
<div class="row g-3 mt-1">
<div class="col-lg-6"><section class="report-card"><div class="card-kicker">Appointments by status</div><p class="report-caption"><?= h($from) ?> through <?= h($to) ?></p><?php if (!$byStatus): ?><div class="empty-state">No appointments in this date range.</div><?php else: ?><div class="table-responsive"><table class="table"><thead><tr><th>Status</th><th>Total</th></tr></thead><tbody><?php foreach ($byStatus as $row): ?><tr><td><?= h(appointment_status_label($row['status'])) ?></td><td><?= h($row['total']) ?></td></tr><?php endforeach; ?></tbody></table></div><?php endif; ?></section></div>
<div class="col-lg-6"><section class="report-card"><div class="card-kicker">Appointments by month and status</div><p class="report-caption">Grouped summary for the selected date range.</p><?php if (!$byMonth): ?><div class="empty-state">No monthly activity in this date range.</div><?php else: ?><div class="table-responsive"><table class="table"><thead><tr><th>Month</th><th>Status</th><th>Total</th></tr></thead><tbody><?php foreach ($byMonth as $row): ?><tr><td><?= h($row['month_key']) ?></td><td><?= h(appointment_status_label($row['status'])) ?></td><td><?= h($row['total']) ?></td></tr><?php endforeach; ?></tbody></table></div><?php endif; ?></section></div>
</div>
