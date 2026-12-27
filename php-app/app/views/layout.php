<?php $flashMessage = $flashMessage ?? null; ?>
<!doctype html>
<html lang="en">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="description" content="Dr. Abiy Dental Clinic patient services and appointment management demo">
    <title><?= h($pageTitle) ?> | Dr. Abiy Dental Clinic</title>
    <link href="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/css/bootstrap.min.css" rel="stylesheet" integrity="sha384-QWTKZyjpPEjISv5WaRU9OFeRpok6YctnYmDr5pNlyT2bRjXh0JMhjY6hW+ALEwIH" crossorigin="anonymous">
    <link href="assets/app.css" rel="stylesheet">
</head>
<body>
<nav class="navbar navbar-expand-lg clinic-navbar">
    <div class="container">
        <a class="navbar-brand" href="?page=home"><span class="brand-tooth" aria-hidden="true">✦</span> Dr. Abiy <span class="brand-light">Dental Clinic</span></a>
        <button class="navbar-toggler" type="button" data-bs-toggle="collapse" data-bs-target="#mainNav" aria-controls="mainNav" aria-expanded="false" aria-label="Toggle navigation"><span class="navbar-toggler-icon"></span></button>
        <div class="collapse navbar-collapse" id="mainNav">
            <div class="navbar-nav ms-auto align-items-lg-center gap-lg-1">
                <a class="nav-link" href="?page=home#services">Services</a>
                <a class="nav-link" href="?page=home#dentists">Dentists</a>
                <?php if ($user): ?>
                    <a class="nav-link" href="?page=<?= h(role_home($user['role'])) ?>">Dashboard</a>
                    <?php if (in_array($user['role'], ['admin', 'cashier'], true)): ?><a class="nav-link" href="?page=reports">Reports</a><?php endif; ?>
                    <?php if ($user['role'] === 'admin'): ?><a class="nav-link" href="?page=manage&amp;tab=services">Manage</a><?php endif; ?>
                    <span class="nav-user"><?= h($user['full_name']) ?> <span class="role-label"><?= h(ucfirst($user['role'])) ?></span></span>
                    <form method="post" action="?page=<?= h($page) ?>" class="nav-logout">
                        <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>">
                        <input type="hidden" name="action" value="logout">
                        <button class="btn btn-sm btn-outline-light" type="submit">Logout</button>
                    </form>
                <?php else: ?>
                    <a class="nav-link" href="?page=login">Login / Register</a>
                    <a class="btn btn-sm btn-light ms-lg-2" href="?page=login#register">Book a visit</a>
                <?php endif; ?>
            </div>
        </div>
    </div>
</nav>
<main class="container main-wrap">
    <?php if ($flashMessage): ?>
        <div class="alert alert-<?= h($flashMessage['type'] ?? 'success') ?> alert-dismissible fade show" role="status">
            <?= h($flashMessage['message'] ?? '') ?>
            <button type="button" class="btn-close" data-bs-dismiss="alert" aria-label="Close"></button>
        </div>
    <?php endif; ?>
    <?= $pageContent ?>
</main>
<footer class="clinic-footer">
    <div class="container d-flex flex-column flex-md-row justify-content-between gap-2">
        <span><strong>Dr. Abiy Dental Clinic</strong> · Patient services demo</span>
        <span>Use fictional records for coursework. Clinic contact details are not published here.</span>
    </div>
</footer>
<script src="https://cdn.jsdelivr.net/npm/bootstrap@5.3.3/dist/js/bootstrap.bundle.min.js" integrity="sha384-YvpcrYf0tY3lHB60NNkmXc5s9fDVZLESaAA55NDzOxhy9GkcIdslK1eN7N6jIeHz" crossorigin="anonymous"></script>
<script src="assets/app.js" defer></script>
</body>
</html>
