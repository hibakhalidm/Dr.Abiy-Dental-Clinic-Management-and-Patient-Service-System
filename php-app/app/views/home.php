<?php
$services = query_all('SELECT service_name, description, price, duration_minutes FROM services WHERE active = 1 ORDER BY service_name');
$dentists = query_all('SELECT full_name, specialization FROM dentists WHERE active = 1 ORDER BY full_name');
?>
<section class="hero-panel">
    <div class="hero-copy">
        <p class="eyebrow">DENTAL CARE, MADE EASIER</p>
        <h1>Healthy smiles,<br><span>easy booking.</span></h1>
        <p class="hero-lead">Review services, request an appointment, and follow your visit from one patient account.</p>
        <div class="d-flex flex-wrap gap-2 mt-4">
            <a class="btn btn-primary btn-lg" href="?page=login#register">Book an appointment</a>
            <a class="btn btn-outline-secondary btn-lg" href="#services">Explore services</a>
        </div>
        <div class="hero-assurance"><span>✓</span> Your appointments and visit notes stay private to your role</div>
    </div>
    <div class="hero-card" aria-label="Visit planning summary">
        <div class="hero-card-icon" aria-hidden="true">✦</div>
        <p class="eyebrow">PATIENT VISIT · ORGANIZED</p>
        <h2>Care in one place</h2>
        <p>Appointments · queue · billing</p>
        <div class="mini-steps"><span>01</span> Choose a service and a time</div>
        <div class="mini-steps"><span>02</span> Check in with reception</div>
        <div class="mini-steps"><span>03</span> Follow the visit status</div>
    </div>
</section>

<section class="section-block" id="services">
    <div class="section-heading"><div><p class="eyebrow">CLINIC SERVICES</p><h2>Find the care you need</h2></div><p>Prices shown are fictional demonstration values.</p></div>
    <?php if (!$services): ?>
        <div class="empty-state">No active services are listed yet. An administrator can add them after setup.</div>
    <?php else: ?>
        <div class="row g-3">
            <?php foreach ($services as $service): ?>
                <div class="col-sm-6 col-lg-3"><article class="service-card h-100"><div class="service-mark" aria-hidden="true">✦</div><h3><?= h($service['service_name']) ?></h3><p><?= h($service['description']) ?></p><div class="service-meta"><strong><?= h(money($service['price'])) ?> ETB</strong><span><?= h($service['duration_minutes']) ?> min</span></div></article></div>
            <?php endforeach; ?>
        </div>
    <?php endif; ?>
</section>

<section class="section-block" id="dentists">
    <div class="section-heading"><div><p class="eyebrow">DENTAL TEAM</p><h2>Meet the dentists</h2></div><p>Demo profiles are managed by clinic staff.</p></div>
    <?php if (!$dentists): ?>
        <div class="empty-state">No active dentist profiles are listed yet.</div>
    <?php else: ?>
        <div class="row g-3">
            <?php foreach ($dentists as $dentist): ?>
                <div class="col-md-6 col-lg-4"><article class="dentist-card"><div class="dentist-avatar" aria-hidden="true"><?= h(text_first_character($dentist['full_name'])) ?></div><div><h3><?= h($dentist['full_name']) ?></h3><p><?= h($dentist['specialization']) ?></p><span class="badge text-bg-light">Demo profile</span></div></article></div>
            <?php endforeach; ?>
        </div>
    <?php endif; ?>
</section>
<div class="urgent-note"><strong>Need urgent dental attention?</strong> Do not wait for an online appointment. Contact the clinic or an appropriate emergency service directly.</div>
