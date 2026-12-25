document.addEventListener('DOMContentLoaded', () => {
    // Set current year in footer
    document.getElementById('year').textContent = new Date().getFullYear();

    // Mobile Menu Toggle & Navigation
    const mobileMenuBtn = document.querySelector('.mobile-menu-btn');
    const navLinks = document.querySelector('.nav-links');
    const navOverlay = document.getElementById('navOverlay');
    const mobileMenuIcon = document.querySelector('.mobile-menu-btn i');

    function openMobileMenu() {
        if (!navLinks) return;
        navLinks.classList.add('active');
        if (navOverlay) navOverlay.classList.add('active');
        if (mobileMenuIcon) {
            mobileMenuIcon.classList.remove('fa-bars');
            mobileMenuIcon.classList.add('fa-xmark');
        }
        document.body.classList.add('nav-open');
        if (mobileMenuBtn) mobileMenuBtn.setAttribute('aria-expanded', 'true');
    }

    function closeMobileMenu() {
        if (!navLinks) return;
        navLinks.classList.remove('active');
        if (navOverlay) navOverlay.classList.remove('active');
        if (mobileMenuIcon) {
            mobileMenuIcon.classList.remove('fa-xmark');
            mobileMenuIcon.classList.add('fa-bars');
        }
        document.body.classList.remove('nav-open');
        if (mobileMenuBtn) mobileMenuBtn.setAttribute('aria-expanded', 'false');
    }

    if (mobileMenuBtn && navLinks) {
        mobileMenuBtn.addEventListener('click', () => {
            if (navLinks.classList.contains('active')) {
                closeMobileMenu();
            } else {
                openMobileMenu();
            }
        });

        if (navOverlay) {
            navOverlay.addEventListener('click', closeMobileMenu);
        }

        // Close on Escape key press
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && navLinks.classList.contains('active')) {
                closeMobileMenu();
            }
        });
    }

    // Close mobile menu when a navigation or CTA link is clicked
    const menuLinks = document.querySelectorAll('.nav-link, .mobile-nav-cta');
    menuLinks.forEach(link => {
        link.addEventListener('click', () => {
            closeMobileMenu();
        });
    });

    // Navbar scroll effect
    const header = document.getElementById('header');
    const navItems = document.querySelectorAll('.nav-link');
    
    window.addEventListener('scroll', () => {
        if (window.scrollY > 50) {
            header.classList.add('scrolled');
        } else {
            header.classList.remove('scrolled');
        }
        
        // Active link highlighting on scroll
        let current = '';
        const sections = document.querySelectorAll('.section');
        
        sections.forEach(section => {
            const sectionTop = section.offsetTop;
            if (window.scrollY >= sectionTop - 150) {
                current = section.getAttribute('id');
            }
        });

        navItems.forEach(link => {
            link.classList.remove('active');
            if (current && link.getAttribute('href') === `#${current}`) {
                link.classList.add('active');
            }
        });
    });

    // Scroll Reveal Animation (Intersection Observer)
    const revealElements = document.querySelectorAll('.reveal-up, .reveal-left, .reveal-right');
    
    const revealOptions = {
        threshold: 0.15,
        rootMargin: "0px 0px -50px 0px"
    };

    const revealOnScroll = new IntersectionObserver(function(entries, observer) {
        entries.forEach(entry => {
            if (!entry.isIntersecting) {
                return;
            } else {
                entry.target.classList.add('active');
                observer.unobserve(entry.target);
            }
        });
    }, revealOptions);

    revealElements.forEach(el => {
        revealOnScroll.observe(el);
    });

    // Contact Tabs & Repair Order Form vs Quick Question Form
    const contactTabBtns = document.querySelectorAll('.contact-tab-btn');
    contactTabBtns.forEach((btn) => {
        btn.addEventListener('click', () => {
            contactTabBtns.forEach((b) => {
                b.classList.remove('active');
                b.setAttribute('aria-selected', 'false');
            });
            document.querySelectorAll('.contact-tab-panel').forEach((p) => {
                p.style.display = 'none';
            });
            btn.classList.add('active');
            btn.setAttribute('aria-selected', 'true');
            const targetPanel = document.getElementById(btn.dataset.target);
            if (targetPanel) targetPanel.style.display = 'block';
        });
    });

    const repairForm = document.getElementById('repairForm');
    if (repairForm) {
        const repairCategoryEl = document.getElementById('repairCategory');
        const repairServiceEl = document.getElementById('repairService');
        const repairDeviceEl = document.getElementById('repairDevice');
        const repairFormActions = document.getElementById('repairFormActions');
        const repairSuccessState = document.getElementById('repairSuccessState');
        const repairSuccessText = document.getElementById('repairSuccessText');
        const repairWhatsappBtn = document.getElementById('repairWhatsappBtn');
        const repairResendBtn = document.getElementById('repairResendBtn');

        const SERVICES_BY_CATEGORY = {
            Telefon: [
                'Înlocuire display',
                'Înlocuire baterie',
                'Capac baterie',
                'Modul încărcare',
                'Camere',
                'Placă de bază',
                'Difuzoare',
                'Diagnosticare / Altă problemă'
            ],
            Laptop: [
                'Mentenanță / Curățare',
                'Înlocuire ecran',
                'Înlocuire baterie',
                'Upgrade RAM / SSD',
                'Înlocuire tastatură',
                'Balamale / Carcasă',
                'Cooler / Difuzoare',
                'Diagnosticare / Altă problemă'
            ],
            PC: [
                'Mentenanță / Curățare',
                'Asamblare PC',
                'Upgrade RAM / SSD',
                'Cooler / Cooler CPU',
                'Sursă / Carcasă',
                'Procesor / Placă video',
                'Placă de bază',
                'Diagnosticare / Altă problemă'
            ],
            'Consolă': [
                'Mentenanță / Curățare',
                'Port HDMI / Alimentare',
                'Controller / Hardware',
                'Diagnosticare / Altă problemă'
            ],
            Altul: [
                'Diagnosticare',
                'Reparație hardware',
                'Mentenanță / Curățare',
                'Altă problemă'
            ]
        };

        const PLACEHOLDERS = {
            Telefon: 'Model exact (ex: iPhone 13, Galaxy S24)',
            Laptop: 'Model exact (ex: MacBook Air M1, Lenovo)',
            'Consolă': 'Model exact (ex: PS5, Xbox Series X)',
            PC: 'Configurație sau model PC',
            Altul: 'Scrie dispozitivul și modelul exact'
        };

        function updateRepairServices() {
            if (!repairCategoryEl || !repairServiceEl) return;
            const list = SERVICES_BY_CATEGORY[repairCategoryEl.value] || SERVICES_BY_CATEGORY.Altul;
            repairServiceEl.innerHTML = list
                .map((s) => `<option value="${escapeText(s)}">${escapeText(s)}</option>`)
                .join('');
        }

        if (repairCategoryEl && repairDeviceEl) {
            updateRepairServices();
            repairCategoryEl.addEventListener('change', () => {
                repairDeviceEl.placeholder = PLACEHOLDERS[repairCategoryEl.value] || 'Model exact';
                updateRepairServices();
            });
        }

        repairForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const submitBtn = document.getElementById('repairSubmitBtn');
            const originalHtml = submitBtn.innerHTML;
            submitBtn.innerHTML = 'Se trimite... <i class="fa-solid fa-spinner fa-spin"></i>';
            submitBtn.disabled = true;

            const category = document.getElementById('repairCategory').value;
            const service = document.getElementById('repairService').value;
            const device = document.getElementById('repairDevice').value;
            const productTitle = `Reparație ${category}: ${device} (${service})`;

            const payload = {
                orderType: 'repair',
                productTitle,
                nume: document.getElementById('repairName').value,
                telefon: document.getElementById('repairPhone').value,
                email: document.getElementById('repairEmail').value,
                deliveryMethod: document.getElementById('repairDelivery').value,
                mesaj: document.getElementById('repairMessage').value,
            };

            try {
                const res = await fetch('/api/orders', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                    body: JSON.stringify(payload),
                });
                const result = await res.json();
                if (!res.ok || !result.success) {
                    alert(result.error || 'A apărut o eroare. Încearcă din nou.');
                    return;
                }

                if (repairFormActions) repairFormActions.style.display = 'none';
                if (repairSuccessState) repairSuccessState.style.display = 'flex';
                if (repairSuccessText) {
                    repairSuccessText.textContent = `Cerere înregistrată (#${result.orderCode}) ✓`;
                }
                if (repairWhatsappBtn) {
                    const waText = encodeURIComponent(`Salut Alinutz! Am trimis cererea de reparație ${result.orderCode} pentru "${productTitle}".`);
                    repairWhatsappBtn.href = `https://wa.me/40730381465?text=${waText}`;
                }
                repairForm.reset();
            } catch {
                alert('Eroare de rețea. Verifică conexiunea la internet.');
            } finally {
                submitBtn.innerHTML = originalHtml;
                submitBtn.disabled = false;
            }
        });

        if (repairResendBtn && repairFormActions && repairSuccessState) {
            repairResendBtn.addEventListener('click', () => {
                repairSuccessState.style.display = 'none';
                repairFormActions.style.display = 'block';
            });
        }
    }

    // Quick Question Form Logic (Resend API prin Vercel Serverless Function)
    const contactForm = document.getElementById('contactForm');
    if (contactForm) {
        const formActions = document.getElementById('formActions');
        const formSuccessState = document.getElementById('formSuccessState');
        const resendBtn = document.getElementById('resendBtn');

        contactForm.addEventListener('submit', async function(e) {
            e.preventDefault();
            
            const nume = document.getElementById('name').value;
            const telefon = document.getElementById('phone').value;
            const email = document.getElementById('email').value;
            const mesaj = document.getElementById('message').value;
            const submitBtn = document.getElementById('submitBtn') || contactForm.querySelector('button[type="submit"]');

            // Schimbam textul butonului în timpul trimiterii
            const originalBtnText = submitBtn.innerHTML;
            submitBtn.innerHTML = 'Se trimite... <i class="fa-solid fa-spinner fa-spin"></i>';
            submitBtn.disabled = true;

            try {
                const response = await fetch('/api/send-email', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'Accept': 'application/json'
                    },
                    body: JSON.stringify({
                        nume: nume,
                        telefon: telefon,
                        email: email,
                        dispozitiv: 'Întrebare rapidă de pe site',
                        mesaj: mesaj
                    })
                });

                const result = await response.json();
                if (response.ok && result.success) {
                    if (formActions && formSuccessState) {
                        formActions.style.display = 'none';
                        formSuccessState.style.display = 'flex';
                    } else {
                        alert("Mesajul a fost trimis cu succes! Te vom contacta în curând.");
                    }
                    contactForm.reset();
                } else {
                    alert(result.error || "A apărut o eroare. Te rugăm să încerci din nou.");
                    console.error(result);
                }
            } catch (error) {
                alert("Eroare de rețea. Verifică conexiunea la internet.");
                console.error(error);
            } finally {
                submitBtn.innerHTML = originalBtnText;
                submitBtn.disabled = false;
            }
        });

        if (resendBtn && formActions && formSuccessState) {
            resendBtn.addEventListener('click', () => {
                formSuccessState.style.display = 'none';
                formActions.style.display = 'block';
            });
        }
    }

    // Slideshow Logic
    const slides = document.querySelectorAll('.slide');
    const dots = document.querySelectorAll('.dot');
    let currentSlideIndex = 0;
    let slideInterval;

    function showSlide(index) {
        if (slides.length === 0) return;
        slides.forEach(slide => slide.classList.remove('active'));
        dots.forEach(dot => dot.classList.remove('active'));
        
        currentSlideIndex = (index + slides.length) % slides.length;
        slides[currentSlideIndex].classList.add('active');
        if (dots.length > currentSlideIndex) {
            dots[currentSlideIndex].classList.add('active');
        }
    }

    function nextSlide() {
        showSlide(currentSlideIndex + 1);
    }

    function startSlideShow() {
        slideInterval = setInterval(nextSlide, 3500); // changes every 3.5 seconds
    }

    // Global functions for inline HTML event handlers (onclick="currentSlide(N)")
    window.currentSlide = function(index) {
        clearInterval(slideInterval);
        showSlide(index);
        startSlideShow();
    };

    window.moveSlide = function(direction) {
        clearInterval(slideInterval);
        showSlide(currentSlideIndex + direction);
        startSlideShow();
    };

    if (slides.length > 0) {
        startSlideShow();
    }

    // FAQ Accordion Logic
    const accordionHeaders = document.querySelectorAll('.accordion-header');
    accordionHeaders.forEach(header => {
        header.addEventListener('click', () => {
            const item = header.parentElement;
            const content = header.nextElementSibling;
            
            // Close other open FAQ items
            const openItems = document.querySelectorAll('.accordion-item.open');
            openItems.forEach(openItem => {
                if (openItem !== item) {
                    openItem.classList.remove('open');
                    openItem.querySelector('.accordion-content').style.maxHeight = null;
                }
            });
            
            item.classList.toggle('open');
            if (item.classList.contains('open')) {
                content.style.maxHeight = content.scrollHeight + "px";
            } else {
                content.style.maxHeight = null;
            }
        });
    });

    // ======================================================================
    // "De vânzare" Catalog & Order Modal Logic
    // ======================================================================
    const forSaleGrid = document.getElementById('forSaleGrid');
    const forSaleFilters = document.getElementById('forSaleFilters');
    const orderModal = document.getElementById('orderModal');
    const orderModalClose = document.getElementById('orderModalClose');
    const orderForm = document.getElementById('orderForm');
    const orderFormActions = document.getElementById('orderFormActions');
    const orderSuccessState = document.getElementById('orderSuccessState');
    const orderSuccessDetails = document.getElementById('orderSuccessDetails');
    const orderWhatsappBtn = document.getElementById('orderWhatsappBtn');
    const orderSelectedProduct = document.getElementById('orderSelectedProduct');

    let allProducts = [];
    let activeCategory = 'all';

    function escapeText(value = '') {
        return String(value)
            .replace(/&/g, '&amp;')
            .replace(/</g, '&lt;')
            .replace(/>/g, '&gt;')
            .replace(/"/g, '&quot;')
            .replace(/'/g, '&#039;');
    }

    function formatLei(value) {
        const num = Number(value || 0);
        return Number.isInteger(num) ? `${num} Lei` : `${num.toFixed(2).replace('.', ',')} Lei`;
    }

    function getStatusBadge(status) {
        if (status === 'reserved') return { label: 'Rezervat', cls: 'status-reserved' };
        if (status === 'sold') return { label: 'Vândut', cls: 'status-sold' };
        return { label: 'Disponibil', cls: 'status-available' };
    }

    function renderProducts() {
        if (!forSaleGrid) return;

        const filtered = activeCategory === 'all'
            ? allProducts
            : allProducts.filter((p) => (p.category || '').toLowerCase() === activeCategory.toLowerCase());

        if (filtered.length === 0) {
            forSaleGrid.innerHTML = `
                <div class="for-sale-empty glass-card">
                    <i class="fa-solid fa-box-open text-accent"></i>
                    <p>Momentan nu sunt produse afișate în această categorie. Scrie-ne pe WhatsApp sau prin formular pentru oferte disponibile!</p>
                    <a href="#contact" class="btn btn-secondary">Întreabă pe Alinutz</a>
                </div>
            `;
            return;
        }

        forSaleGrid.innerHTML = filtered.map((product) => {
            const badge = getStatusBadge(product.status);
            const isSold = product.status === 'sold';
            const btnLabel = product.status === 'reserved' ? 'Întreabă disponibilitate' : (isSold ? 'Vândut' : 'Comandă / Rezervă');
            const imgHtml = product.image_url
                ? `<img src="${escapeText(product.image_url)}" alt="${escapeText(product.title)}" loading="lazy">`
                : `<div class="product-image-placeholder"><i class="fa-solid fa-mobile-screen-button"></i></div>`;

            return `
                <article class="product-card glass-card">
                    <div class="product-image-wrap">
                        ${imgHtml}
                        <span class="product-status-badge ${badge.cls}">${badge.label}</span>
                    </div>
                    <div class="product-body">
                        <div class="product-meta">
                            <span>${escapeText(product.category || 'Dispozitiv')}</span>
                            <span>${escapeText(product.condition || 'Verificat')}</span>
                        </div>
                        <h3 class="product-title">${escapeText(product.title)}</h3>
                        ${product.specs ? `<p class="product-specs">${escapeText(product.specs)}</p>` : ''}
                        ${product.warranty ? `<div class="product-warranty"><i class="fa-solid fa-shield-halved"></i> ${escapeText(product.warranty)}</div>` : ''}
                        <div class="product-footer">
                            <span class="product-price">${formatLei(product.price_lei)}</span>
                            <button type="button" class="btn btn-primary btn-order-product" data-id="${escapeText(product.id)}" ${isSold ? 'disabled' : ''}>
                                ${btnLabel}
                            </button>
                        </div>
                    </div>
                </article>
            `;
        }).join('');

        forSaleGrid.querySelectorAll('.btn-order-product').forEach((btn) => {
            btn.addEventListener('click', () => {
                const product = allProducts.find((p) => String(p.id) === btn.dataset.id);
                if (product) openOrderModal(product);
            });
        });
    }

    function openOrderModal(product) {
        if (!orderModal || !orderForm) return;
        orderForm.reset();
        if (orderFormActions) orderFormActions.style.display = 'block';
        if (orderSuccessState) orderSuccessState.style.display = 'none';

        document.getElementById('orderProductId').value = product.id || '';
        document.getElementById('orderProductTitle').value = product.title || '';
        document.getElementById('orderProductPrice').value = product.price_lei ?? '';

        if (orderSelectedProduct) {
            orderSelectedProduct.innerHTML = `
                <span>${escapeText(product.title)}</span>
                <span class="text-accent">${formatLei(product.price_lei)}</span>
            `;
        }

        orderModal.classList.add('open');
        orderModal.setAttribute('aria-hidden', 'false');
        document.body.style.overflow = 'hidden';
    }

    function closeOrderModal() {
        if (!orderModal) return;
        orderModal.classList.remove('open');
        orderModal.setAttribute('aria-hidden', 'true');
        document.body.style.overflow = '';
    }

    if (orderModalClose) {
        orderModalClose.addEventListener('click', closeOrderModal);
    }

    if (orderModal) {
        orderModal.addEventListener('click', (e) => {
            if (e.target === orderModal) closeOrderModal();
        });
        document.addEventListener('keydown', (e) => {
            if (e.key === 'Escape' && orderModal.classList.contains('open')) {
                closeOrderModal();
            }
        });
    }

    if (forSaleFilters) {
        forSaleFilters.querySelectorAll('.filter-pill').forEach((pill) => {
            pill.addEventListener('click', () => {
                forSaleFilters.querySelectorAll('.filter-pill').forEach((p) => p.classList.remove('active'));
                pill.classList.add('active');
                activeCategory = pill.dataset.category || 'all';
                renderProducts();
            });
        });
    }

    if (orderForm) {
        orderForm.addEventListener('submit', async (e) => {
            e.preventDefault();
            const submitBtn = document.getElementById('orderSubmitBtn');
            const originalHtml = submitBtn.innerHTML;
            submitBtn.innerHTML = 'Se trimite comanda... <i class="fa-solid fa-spinner fa-spin"></i>';
            submitBtn.disabled = true;

            const payload = {
                productId: document.getElementById('orderProductId').value,
                productTitle: document.getElementById('orderProductTitle').value,
                productPrice: document.getElementById('orderProductPrice').value,
                nume: document.getElementById('orderName').value,
                telefon: document.getElementById('orderPhone').value,
                email: document.getElementById('orderEmail').value,
                deliveryMethod: document.getElementById('orderDelivery').value,
                mesaj: document.getElementById('orderNotes').value,
            };

            try {
                const res = await fetch('/api/orders', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
                    body: JSON.stringify(payload),
                });
                const result = await res.json();
                if (!res.ok || !result.success) {
                    alert(result.error || 'Nu am putut trimite comanda. Încearcă din nou.');
                    return;
                }

                if (orderFormActions) orderFormActions.style.display = 'none';
                if (orderSuccessState) orderSuccessState.style.display = 'flex';
                if (orderSuccessDetails) {
                    orderSuccessDetails.textContent = `Număr comandă: #${result.orderCode}. Alinutz a primit cererea ta și te va contacta în curând.`;
                }
                if (orderWhatsappBtn) {
                    const waText = encodeURIComponent(`Salut Alinutz! Am plasat comanda ${result.orderCode} pentru "${payload.productTitle}".`);
                    orderWhatsappBtn.href = `https://wa.me/40730381465?text=${waText}`;
                }
            } catch {
                alert('Eroare de rețea. Verifică conexiunea și încearcă din nou.');
            } finally {
                submitBtn.innerHTML = originalHtml;
                submitBtn.disabled = false;
            }
        });
    }

    async function loadForSaleProducts() {
        if (!forSaleGrid) return;
        try {
            const res = await fetch('/api/products');
            if (!res.ok) throw new Error('HTTP error');
            const data = await res.json();
            allProducts = Array.isArray(data.products) ? data.products : [];
            renderProducts();
        } catch {
            allProducts = [];
            renderProducts();
        }
    }

    loadForSaleProducts();
});

