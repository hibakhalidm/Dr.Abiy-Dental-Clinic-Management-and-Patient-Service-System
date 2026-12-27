<section class="page-heading"><p class="eyebrow">PATIENT PORTAL</p><h1>Login or register</h1><p>Patients can create an account. Clinic staff sign in with their assigned account.</p></section>
<div class="row g-4 auth-grid">
    <div class="col-lg-6">
        <section class="content-card h-100">
            <div class="card-kicker">Welcome back</div>
            <h2>Sign in</h2>
            <form method="post" action="?page=login" class="needs-validation" novalidate>
                <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>">
                <input type="hidden" name="action" value="login">
                <div class="mb-3"><label class="form-label" for="login-email">Email</label><input class="form-control" id="login-email" type="email" name="email" autocomplete="username" required><div class="invalid-feedback">Enter your email address.</div></div>
                <div class="mb-3"><label class="form-label" for="login-password">Password</label><input class="form-control" id="login-password" type="password" name="password" autocomplete="current-password" required><div class="invalid-feedback">Enter your password.</div></div>
                <button class="btn btn-primary" type="submit">Login</button>
            </form>
        </section>
    </div>
    <div class="col-lg-6" id="register">
        <section class="content-card h-100">
            <div class="card-kicker">New patient</div>
            <h2>Create your account</h2>
            <form method="post" action="?page=login" class="needs-validation" novalidate>
                <input type="hidden" name="csrf_token" value="<?= h(csrf_token()) ?>">
                <input type="hidden" name="action" value="register">
                <div class="mb-3"><label class="form-label" for="register-name">Full name</label><input class="form-control" id="register-name" name="full_name" minlength="2" maxlength="120" required><div class="invalid-feedback">Enter your name.</div></div>
                <div class="mb-3"><label class="form-label" for="register-phone">Phone</label><input class="form-control" id="register-phone" name="phone" type="tel" maxlength="30" autocomplete="tel"></div>
                <div class="mb-3"><label class="form-label" for="register-email">Email</label><input class="form-control" id="register-email" type="email" name="email" maxlength="190" autocomplete="email" required><div class="invalid-feedback">Enter a valid email address.</div></div>
                <div class="mb-3"><label class="form-label" for="register-password">Password</label><input class="form-control" id="register-password" type="password" name="password" minlength="10" autocomplete="new-password" required><div class="form-text">Use at least 10 characters.</div></div>
                <button class="btn btn-success" type="submit">Register</button>
            </form>
        </section>
    </div>
</div>
<div class="demo-login-note"><strong>Course demo accounts:</strong> use the sample credentials listed in the README. Change them before any public or real clinic use.</div>
