document.addEventListener('DOMContentLoaded', function () {
    var form = document.getElementById('feedback-form');
    var thanks = document.getElementById('feedback-thanks');
    var sellerRating = document.getElementById('seller-star-rating');
    var ratingValue = document.getElementById('seller-rating-value');
    var starLabels = Array.from(sellerRating.querySelectorAll('.seller-star'));

    function showSellerRating(value) {
        starLabels.forEach(function (label) {
            label.classList.toggle('is-filled', Number(label.dataset.stars) <= value);
        });
        ratingValue.textContent = value ? value + ' out of 5 stars' : 'Choose a rating from 1 to 5';
    }

    starLabels.forEach(function (label) {
        var input = label.querySelector('input');
        label.addEventListener('pointerenter', function () {
            showSellerRating(Number(label.dataset.stars));
        });
        input.addEventListener('change', function () {
            showSellerRating(Number(input.value));
        });
    });

    sellerRating.addEventListener('pointerleave', function () {
        var selected = form.querySelector('input[name="sellerRating"]:checked');
        showSellerRating(selected ? Number(selected.value) : 0);
    });

    form.addEventListener('submit', async function (e) {
        e.preventDefault();
        var submit = form.querySelector('[type="submit"]');
        submit.disabled = true;
        try {
            var values = new FormData(form);
            var orderId = new URLSearchParams(window.location.search).get('order');
            await window.NostalgiaAPI.feedback.review({
                satisfactionRating: Number(values.get('satisfaction')),
                sellerRating: Number(values.get('sellerRating')),
                reviewText: String(values.get('feedback') || '').trim(),
                email: String(values.get('email') || '').trim() || null
            }, orderId);
            form.hidden = true;
            thanks.hidden = false;
            var homeLink = thanks.querySelector('a');
            if (orderId && homeLink) {
                homeLink.href = '../user-orders/user-orders.html';
                homeLink.textContent = 'Back to My Orders';
            }
        } catch (error) {
            await window.NostalgiaDialogs.alert(error.message || 'Your feedback could not be submitted. Please try again.', { title: 'Feedback not sent', tone: 'error' });
        } finally { submit.disabled = false; }
    });
});
