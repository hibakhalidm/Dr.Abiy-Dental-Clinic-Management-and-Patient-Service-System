<?php
declare(strict_types=1);

require __DIR__ . '/../app/bootstrap.php';
require __DIR__ . '/../app/view_helpers.php';
require __DIR__ . '/../app/payments.php';
require __DIR__ . '/../app/actions.php';

$allowedPages = ['home', 'login', 'patient', 'reception', 'dentist', 'cashier', 'admin', 'manage', 'reports', 'appointment-report', 'payment-report', 'payment-return'];
$page = $_GET['page'] ?? 'home';
if (!is_string($page) || !in_array($page, $allowedPages, true)) $page = 'home';
$pageError = null;

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    try {
        handle_post($page);
    } catch (AppError $error) {
        $pageError = ['message' => $error->userMessage, 'type' => $error->kind];
    } catch (Throwable $error) {
        error_log('Dental clinic request failed: ' . $error->getMessage());
        $pageError = ['message' => 'We could not complete that request. Please try again.', 'type' => 'danger'];
    }
}

$user = null;
try {
    $user = current_user();
} catch (Throwable $error) {
    error_log('Dental clinic session lookup failed: ' . $error->getMessage());
    $pageError ??= ['message' => 'The clinic system is temporarily unavailable. Please try again later.', 'type' => 'danger'];
}

$roleAccess = [
    'patient' => ['patient'],
    'reception' => ['receptionist', 'admin'],
    'dentist' => ['dentist'],
    'cashier' => ['cashier', 'admin'],
    'admin' => ['admin'],
    'manage' => ['admin'],
    'reports' => ['admin', 'cashier'],
    'appointment-report' => ['admin', 'cashier'],
    'payment-report' => ['admin', 'cashier'],
];
if (isset($roleAccess[$page])) {
    if (!$user) {
        flash('Please sign in to continue.', 'warning');
        go('login');
    }
    if (!in_array($user['role'], $roleAccess[$page], true)) {
        flash('You do not have permission to open that page.', 'danger');
        go(role_home($user['role']));
    }
}
if ($page === 'login' && $user) go(role_home($user['role']));

$pageTitle = match ($page) {
    'login' => 'Login or register',
    'patient' => 'Patient dashboard',
    'reception' => 'Receptionist dashboard',
    'dentist' => 'Dentist dashboard',
    'cashier' => 'Cashier dashboard',
    'admin' => 'Admin dashboard',
    'manage' => 'Manage clinic',
    'reports' => 'Clinic reports',
    'appointment-report' => 'Appointment report',
    'payment-report' => 'Payment report',
    'payment-return' => 'Payment result',
    default => 'Dental care, made easier',
};

$paymentReturnResult = null;
if ($page === 'payment-return') {
    try {
        $reference = isset($_GET['reference']) && is_string($_GET['reference']) ? $_GET['reference'] : '';
        $token = isset($_GET['token']) && is_string($_GET['token']) ? $_GET['token'] : '';
        $paymentReturnResult = verify_chapa_return($reference, $token);
    } catch (AppError $error) {
        $paymentReturnResult = $error->userMessage;
    } catch (Throwable $error) {
        error_log('Chapa return verification failed: ' . $error->getMessage());
        $paymentReturnResult = 'We could not verify this payment yet. Please contact the clinic cashier.';
    }
}

$flashMessage = $pageError ?? take_flash();
try {
    ob_start();
    require __DIR__ . '/../app/views/' . $page . '.php';
    $pageContent = (string) ob_get_clean();
} catch (AppError $error) {
    if (ob_get_level()) ob_end_clean();
    error_log('Dental clinic page could not load: ' . $error->getMessage());
    $pageContent = '<div class="alert alert-danger" role="alert">The clinic system is temporarily unavailable. Please try again later.</div>';
} catch (Throwable $error) {
    if (ob_get_level()) ob_end_clean();
    error_log('Dental clinic page failed: ' . $error->getMessage());
    $pageContent = '<div class="alert alert-danger" role="alert">We could not load this page. Please try again.</div>';
}
require __DIR__ . '/../app/views/layout.php';
