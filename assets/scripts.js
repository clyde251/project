// External client-side logic for portal.php
(function() {
    const serverData = window.SERVER_DATA || {};
    const carouselImages = [
        'https://images.unsplash.com/photo-1530549387789-4c1017266635?w=600',
        'https://images.unsplash.com/photo-1511886929837-354d827aae26?w=600',
        'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=600'
    ];
    let currentSlide = 0;

    const pricingConfig = serverData.pricingConfig || {
        'Sports Photography': { base: 3500, hours: 2, photos: 50, name: 'Sports Photography' },
        'Portrait Session': { base: 2500, hours: 1, photos: 30, name: 'Portrait Session' },
        'Wedding / Event': { base: 15000, hours: 8, photos: 200, name: 'Wedding / Event' },
        'Commercial Photography': { base: 5000, hours: 3, photos: 75, name: 'Commercial Photography' },
        'Family Photography': { base: 3000, hours: 2, photos: 40, name: 'Family Photography' }
    };

    const extraCharges = serverData.extraCharges || {
        'travel_fee': { name: 'Travel Fee', price: 500 },
        'assistant_fee': { name: 'Photography Assistant', price: 1000 },
        'rush_editing': { name: 'Rush Editing (48hrs)', price: 2000 },
        'extra_hour': { name: 'Extra Hour Coverage', price: 800 },
        'raw_files': { name: 'RAW Files Delivery', price: 1500 },
        'prints_album': { name: 'Prints & Album', price: 3000 }
    };

    // Carousel controls
    function nextSlide() {
        currentSlide = (currentSlide + 1) % carouselImages.length;
        const img = document.getElementById('carousel-image');
        if (img) img.src = carouselImages[currentSlide];
    }

    function prevSlide() {
        currentSlide = (currentSlide - 1 + carouselImages.length) % carouselImages.length;
        const img = document.getElementById('carousel-image');
        if (img) img.src = carouselImages[currentSlide];
    }

    // Extract metadata JSON from notes text
    function parseMetaFromNotes(notes) {
        if (!notes) return null;
        
        try {
            // Look for JSON marker
            const marker = '--- Booking Meta';
            let jsonStr = null;
            const markerPos = notes.indexOf(marker);
            
            if (markerPos !== -1) {
                const after = notes.substring(markerPos);
                const braceIndex = after.indexOf('{');
                if (braceIndex !== -1) {
                    jsonStr = after.substring(braceIndex);
                }
            } else {
                // Fallback: look for last JSON object
                const lastBrace = notes.lastIndexOf('{');
                if (lastBrace !== -1) {
                    jsonStr = notes.substring(lastBrace);
                }
            }
            
            if (jsonStr) {
                return JSON.parse(jsonStr.trim().replace(/---\s*$/gm, ''));
            }
        } catch (e) {
            console.warn('Failed to parse booking meta:', e);
        }
        return null;
    }

    // Extract human-readable notes (strip metadata)
    function extractHumanNotes(notes) {
        if (!notes) return '';
        
        const marker = '--- Booking Meta';
        const pos = notes.indexOf(marker);
        
        if (pos !== -1) {
            return notes.substring(0, pos).trim();
        }
        
        return notes;
    }

    // Format currency
    function formatPeso(amount) {
        if (typeof amount !== 'number' || isNaN(amount)) return '₱0';
        return '₱' + Math.round(amount).toLocaleString('en-PH');
    }

    // Parse quoted amount robustly
    function parseQuotedAmount(raw) {
        if (raw === undefined || raw === null) return null;
        if (typeof raw === 'number') return raw;
        const cleaned = String(raw).replace(/[^\d\-]/g, '');
        const n = Number(cleaned);
        return isNaN(n) ? null : n;
    }

    // Resolve extras array from booking and metadata
    function resolveExtrasFromBooking(booking, meta) {
        let candidates = [];

        // Check meta.extras first
        if (meta && Array.isArray(meta.extras) && meta.extras.length) {
            candidates = meta.extras.slice();
        } else if (meta && typeof meta.extras === 'string' && meta.extras.trim()) {
            candidates = meta.extras.split(',').map(s => s.trim()).filter(Boolean);
        } else if (booking && booking.extras) {
            try {
                if (typeof booking.extras === 'string') {
                    if (booking.extras.trim().startsWith('[')) {
                        candidates = JSON.parse(booking.extras);
                    } else if (booking.extras.includes(',')) {
                        candidates = booking.extras.split(',').map(s => s.trim());
                    } else {
                        candidates = [booking.extras.trim()];
                    }
                } else if (Array.isArray(booking.extras)) {
                    candidates = booking.extras.slice();
                }
            } catch (e) {
                console.warn('Failed to parse extras:', e);
            }
        }

        // Normalize to valid extra keys
        const keys = Object.keys(extraCharges);
        const nameToKey = {};
        keys.forEach(k => {
            nameToKey[extraCharges[k].name.toLowerCase()] = k;
        });

        const normalized = [];
        candidates.forEach(item => {
            if (!item && item !== 0) return;
            const val = String(item).trim();

            if (extraCharges[val]) {
                if (!normalized.includes(val)) normalized.push(val);
                return;
            }

            const lc = val.toLowerCase();
            if (nameToKey[lc]) {
                const k = nameToKey[lc];
                if (!normalized.includes(k)) normalized.push(k);
                return;
            }

            for (let k of keys) {
                if (extraCharges[k].name.toLowerCase().includes(lc)) {
                    if (!normalized.includes(k)) normalized.push(k);
                    return;
                }
            }
        });

        return normalized;
    }

    // Update quotation display
    function updateQuotation() {
        const themeEl = document.getElementById('themeSelect');
        const theme = themeEl ? themeEl.value : '';
        const packageData = pricingConfig[theme] || { base: 0 };
        const packagePrice = packageData.base || 0;

        const extrasChecked = Array.from(document.querySelectorAll('.extra-checkbox:checked'))
            .map(cb => cb.value);
        
        let extrasTotal = 0;
        extrasChecked.forEach(key => {
            if (extraCharges[key]) extrasTotal += extraCharges[key].price;
        });

        const subtotal = packagePrice + extrasTotal;
        const processing = Math.round(subtotal * 0.05);
        const tax = Math.round(subtotal * 0.12);
        const total = subtotal + processing + tax;

        const el = id => document.getElementById(id);
        if (el('quote-package')) el('quote-package').textContent = formatPeso(packagePrice);
        if (el('quote-extras')) el('quote-extras').textContent = formatPeso(extrasTotal);
        if (el('quote-subtotal')) el('quote-subtotal').textContent = formatPeso(subtotal);
        if (el('quote-processing')) el('quote-processing').textContent = formatPeso(processing);
        if (el('quote-tax')) el('quote-tax').textContent = formatPeso(tax);
        if (el('quote-total')) el('quote-total').textContent = formatPeso(total);

        const hidden = el('quotation_total');
        if (hidden) hidden.value = total;
    }

    // Display receipt modal with booking details
    function showReceipt(booking) {
        const pricing = pricingConfig[booking.theme] || pricingConfig['Portrait Session'];
        const meta = parseMetaFromNotes(booking.notes);

        // Resolve extras
        const selectedExtrasKeys = resolveExtrasFromBooking(booking, meta);
        let extrasTotal = 0;
        let extrasHTML = '';

        selectedExtrasKeys.forEach(extraKey => {
            const extra = extraCharges[extraKey];
            if (extra) {
                extrasTotal += extra.price;
                extrasHTML += `
                    <div class="receipt-row">
                        <span class="receipt-label">${extra.name}:</span>
                        <span class="receipt-value">${formatPeso(extra.price)}</span>
                    </div>
                `;
            }
        });

        // Show/hide extras section
        const extrasSection = document.getElementById('extras-section');
        if (selectedExtrasKeys.length > 0) {
            if (extrasSection) extrasSection.style.display = 'block';
            const extrasListEl = document.getElementById('extras-list');
            if (extrasListEl) extrasListEl.innerHTML = extrasHTML;
            const extrasTotalEl = document.getElementById('receipt-extras-total');
            if (extrasTotalEl) extrasTotalEl.textContent = formatPeso(extrasTotal);
            const extrasAmountEl = document.getElementById('receipt-extras-amount');
            if (extrasAmountEl) extrasAmountEl.textContent = formatPeso(extrasTotal);
        } else {
            if (extrasSection) extrasSection.style.display = 'none';
        }

        // Calculate totals
        const packagePrice = pricing.base || 0;
        const subtotal = packagePrice + extrasTotal;
        const processingFee = Math.round(subtotal * 0.05);
        const tax = Math.round(subtotal * 0.12);
        const total = subtotal + processingFee + tax;

        // Helper to set element text content
        const setIf = (id, value) => {
            const el = document.getElementById(id);
            if (el) el.textContent = value;
        };

        // Populate receipt fields
        setIf('receipt-id', booking.id);
        setIf('receipt-theme', booking.theme);
        setIf('receipt-date', formatDate(booking.booking_date));
        setIf('receipt-time', formatTime(booking.booking_time));

        const statusEl = document.getElementById('receipt-status');
        if (statusEl) {
            statusEl.innerHTML = `<span class="status status-${booking.status}">${booking.status}</span>`;
        }

        setIf('receipt-base-price', formatPeso(packagePrice));
        setIf('receipt-hours', `${pricing.hours || 0} hour${pricing.hours > 1 ? 's' : ''}`);
        setIf('receipt-photos', `${pricing.photos || 0} edited photos`);

        setIf('receipt-package-price', formatPeso(packagePrice));
        setIf('receipt-subtotal', formatPeso(subtotal));
        setIf('receipt-processing', formatPeso(processingFee));
        setIf('receipt-tax', formatPeso(tax));
        setIf('receipt-total', formatPeso(total));

        // Payment method
        const paymentMethod = (meta && meta.payment_method) ? meta.payment_method : 'N/A';
        setIf('receipt-payment-method', paymentMethod);

        // Phone number
        const phone = (meta && meta.phone) ? meta.phone : (booking.phone || 'N/A');
        setIf('receipt-phone', phone);

        // Notes section
        const humanNotes = extractHumanNotes(booking.notes);
        const notesSection = document.getElementById('notes-section');
        if (humanNotes) {
            if (notesSection) notesSection.style.display = 'block';
            setIf('receipt-notes-content', humanNotes);
        } else {
            if (notesSection) notesSection.style.display = 'none';
        }

        // Remove previous discrepancy note
        const existingNote = document.getElementById('quotation-discrepancy-note');
        if (existingNote) existingNote.remove();

        // Check for quotation discrepancy
        if (meta && typeof meta.quotation_total !== 'undefined') {
            const quotedRaw = meta.quotation_total;
            const quoted = parseQuotedAmount(quotedRaw);
            if (quoted !== null && quoted !== total) {
                const totalEl = document.getElementById('receipt-total');
                if (totalEl && totalEl.parentNode) {
                    const note = document.createElement('div');
                    note.id = 'quotation-discrepancy-note';
                    note.style.fontSize = '0.85rem';
                    note.style.color = '#c23030';
                    note.style.marginTop = '6px';
                    note.textContent = `Note: Submitted quotation was ${formatPeso(quoted)}, recomputed total is ${formatPeso(total)}.`;
                    totalEl.parentNode.appendChild(note);
                }
            }
        }

        // Show modal
        const modal = document.getElementById('receiptModal');
        if (modal) modal.classList.add('active');
    }

    // Gallery functions
    function openGallery(galleryName) {
        const title = document.getElementById('gallery-title');
        if (title) title.textContent = galleryName;
        
        const subtitle = document.getElementById('gallery-subtitle');
        if (subtitle) subtitle.textContent = 'Sample photos from ' + galleryName;

        const sampleImages = [
            'https://images.unsplash.com/photo-1511886929837-354d827aae26?w=400',
            'https://images.unsplash.com/photo-1530549387789-4c1017266635?w=400',
            'https://images.unsplash.com/photo-1519085360753-af0119f7cbe7?w=400',
            'https://images.unsplash.com/photo-1546519638-68e109498ffc?w=400',
            'https://images.unsplash.com/photo-1522778119026-d647f0596c20?w=400',
            'https://images.unsplash.com/photo-1465145782865-09532f760e6b?w=400'
        ];

        const galleryContent = document.getElementById('gallery-content');
        if (!galleryContent) return;
        galleryContent.innerHTML = '';

        sampleImages.forEach((imgSrc, index) => {
            const item = document.createElement('div');
            item.className = 'gallery-item';
            item.innerHTML = `<img src="${imgSrc}" alt="Photo ${index + 1}">`;
            item.onclick = () => window.open(imgSrc, '_blank');
            galleryContent.appendChild(item);
        });

        const modal = document.getElementById('galleryModal');
        if (modal) modal.classList.add('active');
    }

    // Modal controls
    function closeModal(modalId) {
        const el = document.getElementById(modalId);
        if (el) el.classList.remove('active');
    }

    function showBookingsPanel() {
        const panel = document.getElementById('bookingsPanel');
        if (!panel) return;
        panel.classList.toggle('active');
        if (panel.classList.contains('active')) {
            panel.scrollIntoView({ behavior: 'smooth', block: 'start' });
        }
    }

    function showTab(tabName, event) {
        document.querySelectorAll('.tab-content').forEach(tab => {
            tab.classList.remove('active');
        });
        document.querySelectorAll('.tab-btn').forEach(btn => {
            btn.classList.remove('active');
        });
        const targetTab = document.getElementById(tabName + '-tab');
        if (targetTab) targetTab.classList.add('active');
        if (event && event.target) event.target.classList.add('active');
    }

    // Date/time formatting
    function formatDate(dateStr) {
        try {
            const date = new Date(dateStr);
            return date.toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' });
        } catch (e) {
            return dateStr;
        }
    }

    function formatTime(timeStr) {
        try {
            const [hours, minutes] = timeStr.split(':');
            const hour = parseInt(hours, 10);
            const ampm = hour >= 12 ? 'PM' : 'AM';
            const displayHour = hour % 12 || 12;
            return `${displayHour}:${minutes} ${ampm}`;
        } catch (e) {
            return timeStr;
        }
    }

    // Modal close on outside click
    window.onclick = function(event) {
        if (event.target.classList && event.target.classList.contains('modal')) {
            event.target.classList.remove('active');
        }
    };

    // Initialize on DOM ready
    document.addEventListener('DOMContentLoaded', function() {
        const themeEl = document.getElementById('themeSelect');
        if (themeEl) themeEl.addEventListener('change', updateQuotation);

        document.querySelectorAll('.extra-checkbox').forEach(cb => {
            cb.addEventListener('change', updateQuotation);
        });

        updateQuotation();
    });

    // Expose functions globally
    window.nextSlide = nextSlide;
    window.prevSlide = prevSlide;
    window.openGallery = openGallery;
    window.closeModal = closeModal;
    window.showBookingsPanel = showBookingsPanel;
    window.showTab = showTab;
    window.showReceipt = showReceipt;
})();
