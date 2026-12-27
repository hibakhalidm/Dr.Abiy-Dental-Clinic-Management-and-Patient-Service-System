(() => {
    'use strict';

    document.querySelectorAll('.needs-validation').forEach((form) => {
        form.addEventListener('submit', (event) => {
            if (!form.checkValidity()) {
                event.preventDefault();
                event.stopPropagation();
            }
            form.classList.add('was-validated');
        });
    });

    const serviceSelect = document.querySelector('[data-service-preview]');
    const bookingPreview = document.querySelector('[data-booking-preview]');
    if (serviceSelect && bookingPreview) {
        const updatePreview = () => {
            const option = serviceSelect.options[serviceSelect.selectedIndex];
            const price = option?.dataset.price;
            bookingPreview.textContent = price ? `Estimated service fee: ${Number(price).toFixed(2)} ETB` : 'Choose a service to see its demonstration price.';
        };
        serviceSelect.addEventListener('change', updatePreview);
        updatePreview();
    }

    document.querySelectorAll('[data-confirm]').forEach((button) => {
        button.addEventListener('click', (event) => {
            if (!window.confirm(button.dataset.confirm || 'Continue with this change?')) event.preventDefault();
        });
    });
})();
