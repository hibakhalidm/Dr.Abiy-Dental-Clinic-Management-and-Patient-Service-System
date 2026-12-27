-- Add this to an existing PHP/MySQL coursework database before deploying the hosted checkout update.
ALTER TABLE payments
    ADD COLUMN checkout_amount DECIMAL(10,2) NULL AFTER status,
    ADD COLUMN checkout_url TEXT NULL AFTER checkout_amount,
    ADD COLUMN merchant_reference VARCHAR(20) NULL AFTER checkout_url,
    ADD COLUMN provider_reference VARCHAR(120) NULL AFTER merchant_reference,
    ADD COLUMN checkout_initialized_at DATETIME NULL AFTER provider_reference,
    ADD COLUMN checkout_created_at DATETIME NULL AFTER checkout_initialized_at,
    ADD COLUMN verified_at DATETIME NULL AFTER checkout_created_at,
    ADD UNIQUE KEY uq_payment_merchant_reference (merchant_reference);
