<section class="content-card mx-auto my-5" style="max-width: 680px">
    <p class="eyebrow">CHAPA HOSTED CHECKOUT</p>
    <h1>Payment result</h1>
    <p class="lead mb-4"><?= h($paymentReturnResult ?? 'Payment status is unavailable.') ?></p>
    <p class="text-secondary">The clinic records a payment only after Chapa confirms the amount, currency, and reference with its server.</p>
    <a class="btn btn-primary mt-2" href="?page=home">Return to the clinic website</a>
</section>
