<?php
declare(strict_types=1);

function chapa_secret(): string
{
    $secret = getenv('CHAPA_SECRET_KEY');
    if (!is_string($secret) || trim($secret) === '') {
        throw new AppError('Hosted payments are not configured yet. Please contact the clinic cashier.');
    }
    return trim($secret);
}

function chapa_api_request(string $method, string $path, ?array $payload = null): array
{
    $base = rtrim((string) (getenv('CHAPA_BASE_URL') ?: 'https://api.chapa.global'), '/');
    $parts = parse_url($base);
    if (!is_array($parts) || ($parts['scheme'] ?? '') !== 'https' || ($parts['host'] ?? '') !== 'api.chapa.global') {
        throw new AppError('The Chapa API endpoint is not configured safely.');
    }

    $headers = [
        'Authorization: Bearer ' . chapa_secret(),
        'Accept: application/json',
    ];
    $content = null;
    if ($payload !== null) {
        $content = json_encode($payload, JSON_UNESCAPED_SLASHES | JSON_THROW_ON_ERROR);
        $headers[] = 'Content-Type: application/json';
        $headers[] = 'Idempotency-Key: ' . (string) ($payload['merchant_reference'] ?? '');
    }
    $context = stream_context_create(['http' => [
        'method' => $method,
        'header' => implode("\r\n", $headers),
        'content' => $content ?? '',
        'timeout' => 20,
        'ignore_errors' => true,
        'follow_location' => 0,
        'max_redirects' => 0,
    ]]);
    $body = @file_get_contents($base . $path, false, $context);
    $statusLine = $http_response_header[0] ?? '';
    if (!preg_match('/\s([1-5][0-9]{2})\s/', $statusLine, $match) || $body === false || (int) $match[1] < 200 || (int) $match[1] >= 300) {
        error_log('Chapa API request failed with HTTP status ' . ($match[1] ?? 'unavailable'));
        throw new AppError('Chapa could not prepare or verify this payment. Please try again or contact the cashier.');
    }
    try {
        $decoded = json_decode($body, true, 32, JSON_THROW_ON_ERROR);
    } catch (JsonException $error) {
        error_log('Chapa API returned invalid JSON.');
        throw new AppError('Chapa returned an unreadable response. Please try again.');
    }
    if (!is_array($decoded)) throw new AppError('Chapa returned an invalid response. Please try again.');
    return $decoded;
}

function chapa_return_url(string $reference): string
{
    $appUrl = rtrim((string) (getenv('APP_URL') ?: ''), '/');
    $parts = parse_url($appUrl);
    if (!is_array($parts) || !in_array($parts['scheme'] ?? '', ['https', 'http'], true) || empty($parts['host']) || isset($parts['user']) || isset($parts['pass']) || isset($parts['fragment'])) {
        throw new AppError('The public application URL is not configured. Please contact the clinic cashier.');
    }
    if (($parts['scheme'] ?? '') !== 'https' && !in_array($parts['host'], ['localhost', '127.0.0.1'], true)) {
        throw new AppError('Hosted payment returns require a secure public application URL.');
    }
    $token = hash_hmac('sha256', 'drabiy-payment-return-v1:' . $reference, chapa_secret());
    return $appUrl . '/?page=payment-return&reference=' . rawurlencode($reference) . '&token=' . $token;
}

function create_chapa_checkout(int $paymentId): string
{
    $pdo = db();
    $pdo->beginTransaction();
    try {
        $query = $pdo->prepare('SELECT payment_id, amount, amount_paid, status, checkout_amount, checkout_url, merchant_reference, checkout_initialized_at FROM payments WHERE payment_id = ? FOR UPDATE');
        $query->execute([$paymentId]);
        $payment = $query->fetch();
        if (!$payment) throw new AppError('That payment record was not found.');
        if ($payment['status'] === 'paid' || $payment['status'] === 'refunded') throw new AppError('This payment is already closed.');
        $outstanding = round((float) $payment['amount'] - (float) $payment['amount_paid'], 2);
        if ($outstanding < 0.01) throw new AppError('There is no balance left to pay.');
        if (is_string($payment['checkout_url']) && $payment['checkout_url'] !== '') {
            if (round((float) $payment['checkout_amount'], 2) !== $outstanding) {
                throw new AppError('An earlier Chapa link is still open. Ask the cashier to reconcile it before creating another link.');
            }
            $pdo->commit();
            return $payment['checkout_url'];
        }

        $initializedAt = $payment['checkout_initialized_at'] ? strtotime((string) $payment['checkout_initialized_at']) : false;
        if ($payment['merchant_reference'] && $initializedAt !== false && $initializedAt > time() - 300) {
            throw new AppError('A payment link is already being prepared. Refresh this page in a moment.');
        }
        $reference = 'D' . strtoupper(bin2hex(random_bytes(9)));
        $reserve = $pdo->prepare('UPDATE payments SET merchant_reference = ?, checkout_amount = ?, checkout_initialized_at = NOW(), provider_reference = NULL WHERE payment_id = ?');
        $reserve->execute([$reference, number_format($outstanding, 2, '.', ''), $paymentId]);
        $pdo->commit();
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $error;
    }

    try {
        $customerQuery = $pdo->prepare('SELECT u.full_name, u.email, u.phone, s.service_name FROM payments p JOIN appointments a ON a.appointment_id = p.appointment_id JOIN users u ON u.user_id = a.patient_id JOIN services s ON s.service_id = a.service_id WHERE p.payment_id = ?');
        $customerQuery->execute([$paymentId]);
        $customer = $customerQuery->fetch();
        if (!$customer) throw new AppError('The patient information for this payment is unavailable.');
        $nameParts = preg_split('/\s+/', trim((string) $customer['full_name']), 2) ?: ['Patient'];
        $firstName = $nameParts[0] ?: 'Patient';
        $lastName = $nameParts[1] ?? '';
        $request = [
            'amount' => (int) round($outstanding * 100),
            'currency' => 'ETB',
            'merchant_reference' => $reference,
            'customer' => [
                'first_name' => $firstName,
                'last_name' => $lastName,
                'email' => (string) $customer['email'],
                ...($customer['phone'] ? ['phone_number' => preg_replace('/\D+/', '', (string) $customer['phone'])] : []),
            ],
            'return_url' => chapa_return_url($reference),
            'meta' => ['description' => 'Dental clinic invoice ' . $paymentId, 'system' => 'dr-abiy-dental-clinic'],
            'customization' => ['title' => 'Dr. Abiy Dental Clinic', 'description' => (string) $customer['service_name']],
        ];
        $response = chapa_api_request('POST', '/v2/payments/hosted', $request);
        $checkoutUrl = $response['data']['checkout_url'] ?? null;
        if (!is_string($checkoutUrl)) throw new AppError('Chapa did not return a hosted payment link.');
        $urlParts = parse_url($checkoutUrl);
        if (!is_array($urlParts) || ($urlParts['scheme'] ?? '') !== 'https' || ($urlParts['host'] ?? '') !== 'checkout.chapa.global') {
            throw new AppError('Chapa did not return a valid hosted payment link.');
        }
        $pathParts = array_values(array_filter(explode('/', (string) ($urlParts['path'] ?? ''))));
        $providerReference = $pathParts ? (string) end($pathParts) : '';
        if ($providerReference === '') throw new AppError('Chapa returned a payment link without a provider reference.');
        $save = $pdo->prepare('UPDATE payments SET checkout_url = ?, provider_reference = ?, checkout_created_at = NOW() WHERE payment_id = ? AND merchant_reference = ? AND checkout_url IS NULL');
        $save->execute([$checkoutUrl, $providerReference, $paymentId, $reference]);
        if (!$save->rowCount()) throw new AppError('The payment link could not be saved. Ask the cashier to refresh and check the payment record.');
        return $checkoutUrl;
    } catch (Throwable $error) {
        $clear = $pdo->prepare('UPDATE payments SET merchant_reference = NULL, checkout_amount = NULL, checkout_initialized_at = NULL, provider_reference = NULL WHERE payment_id = ? AND merchant_reference = ? AND checkout_url IS NULL');
        $clear->execute([$paymentId, $reference]);
        throw $error;
    }
}

function verify_chapa_return(string $reference, string $token): string
{
    if (!preg_match('/^D[A-F0-9]{18}$/', $reference) || !preg_match('/^[a-f0-9]{64}$/', $token)) {
        return 'This payment return link is invalid. Please contact the clinic cashier.';
    }
    $expectedToken = hash_hmac('sha256', 'drabiy-payment-return-v1:' . $reference, chapa_secret());
    if (!hash_equals($expectedToken, $token)) return 'This payment return link is invalid. Please contact the clinic cashier.';

    $query = db()->prepare('SELECT payment_id, amount, amount_paid, checkout_amount, merchant_reference, provider_reference, verified_at FROM payments WHERE merchant_reference = ? LIMIT 1');
    $query->execute([$reference]);
    $payment = $query->fetch();
    if (!$payment) return 'No matching payment was found. Please contact the clinic cashier.';
    if ($payment['verified_at']) return 'Payment verified. Thank you.';
    if (!$payment['provider_reference'] || $payment['checkout_amount'] === null) return 'The payment link is still being prepared. Please refresh this page in a moment.';

    $response = chapa_api_request('GET', '/v2/payments/' . rawurlencode((string) $payment['provider_reference']) . '/verify');
    $data = $response['data'] ?? null;
    if (!is_array($data)) throw new AppError('Chapa returned an invalid payment verification response.');
    $expectedCents = (int) round((float) $payment['checkout_amount'] * 100);
    $matches = ($data['merchant_reference'] ?? null) === $reference
        && is_numeric($data['amount'] ?? null)
        && (int) round((float) $data['amount']) === $expectedCents
        && ($data['currency'] ?? null) === 'ETB';
    if (!$matches) {
        error_log('Chapa verification details did not match payment reference ' . $reference);
        throw new AppError('The verified payment details did not match this invoice. Please contact the cashier.');
    }
    $providerStatus = (string) ($data['status'] ?? '');
    if (in_array($providerStatus, ['FAILED', 'CANCELLED'], true)) {
        $clear = db()->prepare('UPDATE payments SET checkout_amount = NULL, checkout_url = NULL, merchant_reference = NULL, provider_reference = NULL, checkout_initialized_at = NULL, checkout_created_at = NULL WHERE merchant_reference = ? AND verified_at IS NULL');
        $clear->execute([$reference]);
        return $providerStatus === 'FAILED' ? 'Chapa reports that this payment failed. You can ask the cashier for a new link.' : 'This Chapa payment was cancelled. You can ask the cashier for a new link.';
    }
    if ($providerStatus !== 'SUCCESS') return 'Chapa has not confirmed a successful payment yet. If you completed payment, ask the cashier to check again.';

    $pdo = db();
    $pdo->beginTransaction();
    try {
        $lock = $pdo->prepare('SELECT amount, amount_paid, checkout_amount, merchant_reference, verified_at FROM payments WHERE payment_id = ? FOR UPDATE');
        $lock->execute([(int) $payment['payment_id']]);
        $current = $lock->fetch();
        if (!$current) throw new AppError('The payment record could not be found.');
        if ($current['verified_at']) {
            $pdo->commit();
            return 'Payment verified. Thank you.';
        }
        $currentOutstanding = round((float) $current['amount'] - (float) $current['amount_paid'], 2);
        $verifiedAmount = round((float) $current['checkout_amount'], 2);
        if ($current['merchant_reference'] !== $reference || $verifiedAmount < 0.01 || $verifiedAmount > $currentOutstanding) {
            throw new AppError('The payment was received, but the invoice balance changed. Please contact the cashier to reconcile it.');
        }
        $newPaid = round((float) $current['amount_paid'] + $verifiedAmount, 2);
        $status = $newPaid >= (float) $current['amount'] ? 'paid' : 'partial';
        $update = $pdo->prepare("UPDATE payments SET amount_paid = ?, method = 'chapa', status = ?, verified_at = NOW(), updated_by = NULL WHERE payment_id = ? AND merchant_reference = ?");
        $update->execute([number_format($newPaid, 2, '.', ''), $status, (int) $payment['payment_id'], $reference]);
        $pdo->commit();
        return 'Payment verified. Thank you.';
    } catch (Throwable $error) {
        if ($pdo->inTransaction()) $pdo->rollBack();
        throw $error;
    }
}
