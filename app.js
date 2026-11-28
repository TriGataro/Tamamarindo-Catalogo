/**
 * Tamtamarindo - Aplicación de Catálogo
 * Este script maneja la lógica principal de la tienda: filtrado de productos, 
 * gestión del carrito de compras (usando LocalStorage) y renderizado dinámico.
 */
(() => {
	// --- SELECCIÓN DE ELEMENTOS DEL DOM ---
	// Contenedores principales
	const productGrid = document.querySelector("#productGrid");
	const productCount = document.querySelector("#productCount");
	const emptyState = document.querySelector("#emptyState");
	
	// Controles de filtrado y búsqueda
	const searchInput = document.querySelector("#productSearch");
	const sortSelect = document.querySelector("#productSort");
	const clearFiltersButton = document.querySelector(".clear-filters");
	const categoryButtons = document.querySelectorAll("[data-category]");
	
	// Elementos del carrito (Offcanvas)
	const cartItems = document.querySelector("#cartItems");
	const cartEmpty = document.querySelector("#cartEmpty");
	const cartFooter = document.querySelector("#cartFooter");
	const cartSubtotal = document.querySelector("#cartSubtotal");
	const orderButton = document.querySelector("#copyOrder");
	const sampleSlides = document.querySelector("#sampleSlides");
	const sampleIndicators = document.querySelector("#sampleIndicators");

	// --- CONFIGURACIÓN Y ESTADO INICIAL ---
	// Formateador de moneda para pesos chilenos (ej: $ 1.000)
	const currency = new Intl.NumberFormat("es-CL", { style: "currency", currency: "CLP", maximumFractionDigits: 0 });
	
	// Claves para el almacenamiento local (LocalStorage)
	const cartStorageKey = "casa-botanica-cart";
	const favoriteStorageKey = "casa-botanica-favorites";
	
	// Mapa para búsqueda rápida de productos por ID (mejora el rendimiento)
	const productLookup = new Map(catalogProducts.map((product) => [product.id, product]));
	
	// Variables de estado global de la sesión
	let activeCategory = "Todos";
	let cart = readStorage(cartStorageKey, {});
	let favorites = new Set(readStorage(favoriteStorageKey, []));
	let pendingRemoveId = null;

	/**
	 * Lee datos desde LocalStorage con manejo de errores para evitar fallos si el JSON es inválido.
	 * @param {string} key - Clave a buscar
	 * @param {*} fallback - Valor por defecto si no existe o hay error
	 */
	function readStorage(key, fallback) {
		try {
			const value = JSON.parse(localStorage.getItem(key));
			return value ?? fallback;
		} catch {
			return fallback;
		}
	}

	/**
	 * Guarda datos en LocalStorage de forma segura.
	 * @param {string} key - Clave para guardar
	 * @param {*} value - Valor a serializar a JSON
	 */
	function saveStorage(key, value) {
		try {
			localStorage.setItem(key, JSON.stringify(value));
			return true;
		} catch {
			const status = document.querySelector("#appStatus");
			if (status) status.textContent = "No se pudo guardar el estado en este dispositivo.";
			window.dispatchEvent(new CustomEvent("storage-warning"));
			return false;
		}
	}

	/**
	 * Calcula el porcentaje de descuento basado en precio original y oferta.
	 */
	function discount(product) {
		return Math.round((1 - product.offerPrice / product.price) * 100);
	}

	/**
	 * Obtiene un objeto de producto completo por su ID.
	 */
	function getProductById(id) {
		return productLookup.get(id) || null;
	}

	/**
	 * Función de optimización para la búsqueda.
	 * Evita que el filtrado se ejecute en cada pulsación de tecla, esperando un breve silencio.
	 */
	function debounce(callback, delay = 120) {
		let timeoutId;
		return (...args) => {
			window.clearTimeout(timeoutId);
			timeoutId = window.setTimeout(() => callback(...args), delay);
		};
	}

	/**
	 * Genera la estructura HTML (template literal) para una tarjeta de producto.
	 * Incluye lógica para determinar si es favorito y aplicar clases CSS dinámicas.
	 */
	function productCard(product) {
		const isFavorite = favorites.has(product.id);
		return `
			<article class="product-card" data-view-product="${product.id}" tabindex="0" role="button" aria-label="Ver ${product.name} en tamaño completo">
				<div class="product-image-wrap">
					<img class="product-image" src="${product.image}" alt="${product.name}" loading="lazy">
					<span class="sale-label">-${discount(product)}%</span>
					<button class="favorite-button${isFavorite ? " is-favorite" : ""}" type="button" data-favorite="${product.id}" aria-label="${isFavorite ? "Quitar de" : "Agregar a"} favoritos" aria-pressed="${isFavorite}"><i class="bi ${isFavorite ? "bi-heart-fill" : "bi-heart"} icon-ui" aria-hidden="true"></i></button>
					<button class="quick-add" type="button" data-add="${product.id}"><i class="bi bi-bag-plus-fill icon-ui" aria-hidden="true"></i><span>Agregar</span></button>
				</div>
				<div class="product-info">
					<div class="product-meta"><span>${product.category}</span><span>${product.size}</span></div>
					<h3>${product.name}</h3>
					<p>${product.description}</p>
					<div class="product-prices"><strong>${currency.format(product.offerPrice)}</strong><del>${currency.format(product.price)}</del></div>
				</div>
			</article>`;
	}

	function renderSampleCarousel() {
		const sampleProducts = [
			"kaiak-clasico",
			"crema-manos-castania-ekos",
			"tododia-body-splash-cereza-avellana",
			"kriska-shock",
			"mascara-secret"
		].map((id) => productLookup.get(id));

		sampleSlides.innerHTML = sampleProducts.map((product, index) => `
			<div class="carousel-item${index === 0 ? " active" : ""}" role="group" aria-roledescription="diapositiva" aria-label="${index + 1} de ${sampleProducts.length}">
				<img src="${product.image}" alt="${product.name}">
				<div class="hero-art-caption">
					<span class="hero-art-name">${product.name}</span>
					<span>${product.size}</span>
					<a class="hero-art-link" href="#catalogo" data-featured-product="${product.id}">Ver producto <i class="bi bi-arrow-right" aria-hidden="true"></i></a>
				</div>
			</div>`).join("");
		sampleIndicators.innerHTML = sampleProducts.map((product, index) => `
			<button type="button" data-slide="${index}"${index === 0 ? ' class="active" aria-current="true"' : ""} aria-label="Ver ${product.name}"></button>`).join("");
	}

	// Controla el carrusel propio sin depender de Bootstrap.
	let carouselIndex = 0;
	let carouselTimer;

	function showCarouselSlide(index) {
		const slides = [...sampleSlides.querySelectorAll(".carousel-item")];
		const indicators = [...sampleIndicators.querySelectorAll("[data-slide]")];
		if (!slides.length) return;
		carouselIndex = (index + slides.length) % slides.length;
		slides.forEach((slide, slideIndex) => slide.classList.toggle("active", slideIndex === carouselIndex));
		indicators.forEach((indicator, indicatorIndex) => {
			const selected = indicatorIndex === carouselIndex;
			indicator.classList.toggle("active", selected);
			indicator.toggleAttribute("aria-current", selected);
		});
	}

	function restartCarousel() {
		window.clearInterval(carouselTimer);
		if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
		carouselTimer = window.setInterval(() => showCarouselSlide(carouselIndex + 1), 5000);
	}

	/**
	 * Procesa el catálogo completo para filtrar por búsqueda textual y categoría activa.
	 * También maneja el ordenamiento por precio, nombre o destacados.
	 */
	function filteredProducts() {
		const query = searchInput.value.trim().toLocaleLowerCase("es-CL");
		const filtered = catalogProducts.filter((product) => {
			const matchesCategory = activeCategory === "Todos" || product.category === activeCategory;
			const searchable = `${product.name} ${product.description} ${product.category} ${product.subcategory}`.toLocaleLowerCase("es-CL");
			return product.visible === true && matchesCategory && searchable.includes(query);
		});

		// Lógica de ordenamiento según el selector de la interfaz
		switch (sortSelect.value) {
			case "price-asc":
				filtered.sort((a, b) => a.offerPrice - b.offerPrice);
				break;
			case "price-desc":
				filtered.sort((a, b) => b.offerPrice - a.offerPrice);
				break;
			case "name":
				filtered.sort((a, b) => a.name.localeCompare(b.name, "es-CL"));
				break;
			default:
				// Orden por defecto: productos destacados primero
				filtered.sort((a, b) => Number(b.featured) - Number(a.featured));
		}
		return filtered;
	}

	/**
	 * Actualiza el DOM con los productos filtrados.
	 * También gestiona la visibilidad de estados vacíos y contadores.
	 */
	function renderProducts() {
		const products = filteredProducts();
		productGrid.innerHTML = products.map(productCard).join("");
		productCount.textContent = `${products.length} ${products.length === 1 ? "producto" : "productos"}`;
		
		// Mostrar u ocultar mensaje si no hay resultados
		emptyState.hidden = products.length > 0;
		productGrid.hidden = products.length === 0;
		// Mostrar botón de limpiar solo si hay filtros aplicados
		clearFiltersButton.hidden = !searchInput.value && activeCategory === "Todos";

		// Gestión robusta de imágenes: si falla la carga local/remota, se aplica un estilo visual alternativo
		productGrid.querySelectorAll(".product-image").forEach((image) => {
			image.addEventListener("error", () => {
				image.closest(".product-image-wrap").classList.add("image-unavailable");
				image.remove();
				const status = document.querySelector("#appStatus");
				if (status) status.textContent = "Una imagen no pudo cargarse. El producto sigue disponible.";
			}, { once: true });
		});
	}

	/**
	 * Maneja el cambio de categorías mediante los botones (pills) o navegación superior.
	 * @param {string} category - Nombre de la categoría o "Todos"
	 */
	function setCategory(category) {
		activeCategory = category;
		document.querySelectorAll(".filter-pill").forEach((button) => {
			const selected = button.dataset.category === category;
			button.classList.toggle("is-active", selected);
			button.setAttribute("aria-pressed", String(selected));
		});
		renderProducts();
	}

	/**
	 * Renderiza el carrito de compras, calcula totales y sincroniza con LocalStorage.
	 */
	function renderCart() {
		const entries = Object.entries(cart).filter(([id, quantity]) => productLookup.has(id) && quantity > 0);
		// Limpiar el objeto cart de entradas inválidas
		cart = Object.fromEntries(entries);
		
		const itemCount = entries.reduce((total, [, quantity]) => total + quantity, 0);
		const subtotal = entries.reduce((total, [id, quantity]) => {
			const product = getProductById(id);
			return total + product.offerPrice * quantity;
		}, 0);

		// Actualizar burbujas de conteo en la UI
		document.querySelectorAll(".cart-count").forEach((count) => { count.textContent = itemCount; });
		document.querySelector(".cart-title-count").textContent = `(${itemCount})`;
		
		// Generar lista de productos en el panel lateral del carrito
		cartItems.innerHTML = entries.map(([id, quantity]) => {
			const product = getProductById(id);
			return `
				<article class="cart-item">
					<img src="${product.image}" alt="" loading="lazy" decoding="async">
					<div class="cart-item-info">
						<h3>${product.name}</h3>
						<span>${product.size}</span>
						<strong>${currency.format(product.offerPrice * quantity)}</strong>
						<div class="quantity-control" aria-label="Cantidad de ${product.name}">
							<button type="button" data-quantity="${id}" data-change="-1" aria-label="Quitar una unidad"><i class="bi bi-dash-lg icon-ui" aria-hidden="true"></i></button>
							<span>${quantity}</span>
							<button type="button" data-quantity="${id}" data-change="1" aria-label="Agregar una unidad"><i class="bi bi-plus-lg icon-ui" aria-hidden="true"></i></button>
						</div>
					</div>
					${pendingRemoveId === id ? `
						<div class="remove-confirm" role="group" aria-label="Confirmar eliminación">
							<span>¿Quitar?</span>
							<button type="button" data-confirm-remove="${id}">Sí</button>
							<button type="button" data-cancel-remove="${id}">No</button>
						</div>
					` : `<button class="remove-item" type="button" data-remove="${id}" aria-label="Quitar ${product.name} del carrito"><i class="bi bi-trash3" aria-hidden="true"></i></button>`}
				</article>`;
		}).join("");
		
		// Gestionar estados visibles del carrito
		cartEmpty.hidden = itemCount > 0;
		cartFooter.hidden = itemCount === 0;
		cartSubtotal.textContent = currency.format(subtotal);
		
		// Preparar el mensaje de pedido para WhatsApp
		if (orderButton) {
			const items = Object.entries(cart).map(([id, quantity]) => `${quantity} x ${getProductById(id).name}`).join(", ");
			const text = encodeURIComponent(`Hola, quiero hacer un pedido de los siguientes productos: ${items}`);
			orderButton.href = `https://wa.me/56987028794?text=${text}`;
			orderButton.setAttribute("aria-label", "Enviar pedido por WhatsApp");
		}
		// Persistir cambios
		saveStorage(cartStorageKey, cart);
	}

	/**
	 * Agrega una unidad de producto al carrito y dispara una pequeña animación visual en el botón.
	 */
	function addToCart(id, quantity = 1) {
		cart[id] = (cart[id] || 0) + quantity;
		renderCart();
		
		// Feedback visual en el botón de la tarjeta
		const button = productGrid.querySelector(`[data-add="${id}"]`);
		if (button) {
			const label = button.querySelector("span");
			const icon = button.querySelector("i");
			button.setAttribute("aria-label", `${getProductById(id).name} agregado al carrito`);
			label.textContent = "Agregado";
			icon.className = "bi bi-check-lg";
			button.classList.add("just-added");
			
			// Revertir el botón a su estado original después de 1.4 segundos
			window.setTimeout(() => {
				button.classList.remove("just-added");
				button.setAttribute("aria-label", `Agregar ${getProductById(id).name}`);
				label.textContent = "Agregar";
				icon.className = "bi bi-plus-lg";
			}, 1400);
		}
	}

	// --- CONFIGURACIÓN DE EVENTOS (LISTENERS) ---

	// Categorías de la página principal (Tiles)
	categoryButtons.forEach((button) => {
		button.addEventListener("click", () => {
			setCategory(button.dataset.category);
			document.querySelector("#catalogo").scrollIntoView({ behavior: "smooth" });
		});
	});

	// Enlaces de la barra de navegación superior
	document.querySelectorAll("[data-category-link]").forEach((link) => {
		link.addEventListener("click", () => setCategory(link.dataset.categoryLink));
	});

	// Icono de lupa en la cabecera
	document.querySelector(".search-toggle").addEventListener("click", () => {
		document.querySelector("#catalogo").scrollIntoView({ behavior: "smooth" });
		window.setTimeout(() => searchInput.focus(), 350);
	});

	// Compartir el sitio desde dispositivos móviles y escritorio
	const shareButton = document.querySelector(".share-site");
	const orderToast = document.querySelector("#orderToast");

	function showToast(message) {
		if (!orderToast) return;
		const toastText = orderToast.querySelector(".toast-body span");
		if (toastText) toastText.textContent = message;
		orderToast.classList.add("is-visible");
		window.clearTimeout(orderToast.hideTimer);
		orderToast.hideTimer = window.setTimeout(() => orderToast.classList.remove("is-visible"), 3200);
	}

	window.addEventListener("storage-warning", () => {
		showToast("No se pudo guardar el estado en este dispositivo.");
	});

	if (shareButton) {
		shareButton.addEventListener("click", async () => {
			const shareData = {
				title: document.title,
				text: "Descubre los favoritos de Tamtamarindo.",
				url: window.location.href
			};

			try {
				if (navigator.share) {
					await navigator.share(shareData);
				} else if (navigator.clipboard) {
					await navigator.clipboard.writeText(window.location.href);
					showToast("Enlace copiado. Ya puedes compartirlo.");
				} else {
					window.prompt("Copiar enlace del sitio:", window.location.href);
				}
			} catch (error) {
				if (error?.name !== "AbortError") {
					window.prompt("Copiar enlace del sitio:", window.location.href);
				}
			}
		});
	}

	// Pastillas de filtro sobre el grid
	document.querySelectorAll(".filter-pill").forEach((button) => {
		button.addEventListener("click", () => setCategory(button.dataset.category));
	});

	// Entrada de búsqueda de texto (con debounce para performance)
	searchInput.addEventListener("input", debounce(renderProducts, 120));
	
	// Selector de ordenamiento
	sortSelect.addEventListener("change", renderProducts);
	
	// Botones para resetear filtros
	clearFiltersButton.addEventListener("click", () => {
		searchInput.value = "";
		setCategory("Todos");
	});

	// Los enlaces del carrusel llevan al producto destacado dentro del catálogo
	sampleSlides.addEventListener("click", (event) => {
		const featuredLink = event.target.closest("[data-featured-product]");
		if (!featuredLink) return;
		event.preventDefault();
		const product = getProductById(featuredLink.dataset.featuredProduct);
		if (!product) return;
		searchInput.value = product.name;
		setCategory("Todos");
		document.querySelector("#catalogo").scrollIntoView({ behavior: "smooth" });
	});
	document.querySelector("#resetCatalog").addEventListener("click", () => {
		searchInput.value = "";
		setCategory("Todos");
		searchInput.focus();
	});

	// Delegación de eventos en el Grid de Productos (más eficiente que poner miles de listeners)
	productGrid.addEventListener("click", (event) => {
		const addButton = event.target.closest("[data-add]");
		const favoriteButton = event.target.closest("[data-favorite]");
		const productCardElement = event.target.closest("[data-view-product]");
		
		if (addButton) addToCart(addButton.dataset.add);
		
		if (favoriteButton) {
			const id = favoriteButton.dataset.favorite;
			favorites.has(id) ? favorites.delete(id) : favorites.add(id);
			saveStorage(favoriteStorageKey, [...favorites]);
			renderProducts(); // Re-renderizar para actualizar el estado del icono de corazón
			return;
		}

		if (productCardElement && !addButton) openProductModal(productCardElement.dataset.viewProduct);
	});

	productGrid.addEventListener("keydown", (event) => {
		if (event.key !== "Enter" && event.key !== " ") return;
		if (event.target.closest("button")) return;
		const productCardElement = event.target.closest("[data-view-product]");
		if (!productCardElement) return;
		event.preventDefault();
		openProductModal(productCardElement.dataset.viewProduct);
	});

	// Delegación de eventos en el Carrito (cambiar cantidades o eliminar)
	cartItems.addEventListener("click", (event) => {
		const quantityButton = event.target.closest("[data-quantity]");
		const removeButton = event.target.closest("[data-remove]");
		const confirmRemove = event.target.closest("[data-confirm-remove]");
		const cancelRemove = event.target.closest("[data-cancel-remove]");
		
		if (quantityButton) {
			const id = quantityButton.dataset.quantity;
			cart[id] = (cart[id] || 0) + Number(quantityButton.dataset.change);
			if (cart[id] <= 0) delete cart[id];
			renderCart();
		}
		
		if (removeButton) {
			pendingRemoveId = removeButton.dataset.remove;
			renderCart();
			cartItems.querySelector("[data-confirm-remove]")?.focus();
		}

		if (confirmRemove) {
			delete cart[confirmRemove.dataset.confirmRemove];
			pendingRemoveId = null;
			renderCart();
			showToast("Producto eliminado del carrito.");
		}

		if (cancelRemove) {
			pendingRemoveId = null;
			renderCart();
		}
	});

	// Interceptar el clic en el botón de pedido para abrir WhatsApp
	if (orderButton) {
		orderButton.addEventListener("click", (event) => {
			event.preventDefault();
			if (Object.keys(cart).length === 0) return;
			
			const items = Object.entries(cart).map(([id, quantity]) => `${quantity} x ${getProductById(id).name}`).join(", ");
			const text = encodeURIComponent(`Hola, quiero hacer un pedido de los siguientes productos: ${items}`);
			const waLink = `https://wa.me/56987028794?text=${text}`;
			window.open(waLink, "_blank", "noopener,noreferrer");
		});
	}

	// Controles propios del menú móvil.
	const menuToggle = document.querySelector(".navbar-toggler");
	const mainNavigation = document.querySelector("#mainNavigation");
	if (menuToggle && mainNavigation) {
		menuToggle.addEventListener("click", () => {
			const open = mainNavigation.classList.toggle("is-open");
			menuToggle.classList.toggle("is-open", open);
			menuToggle.setAttribute("aria-expanded", String(open));
		});
		document.querySelectorAll("[data-category-link]").forEach((link) => {
			link.addEventListener("click", () => {
				mainNavigation.classList.remove("is-open");
				menuToggle.classList.remove("is-open");
				menuToggle.setAttribute("aria-expanded", "false");
			});
		});
	}

	// Controles propios del panel lateral del carrito.
	const cartPanel = document.querySelector("#cartPanel");
	const cartBackdrop = document.querySelector(".cart-backdrop");
	const cartTrigger = document.querySelector(".cart-trigger");
	let cartReturnFocus = null;

	// Vista ampliada del producto con cantidad y acceso directo al carrito.
	const productModal = document.querySelector("#productModal");
	const productModalBackdrop = document.querySelector(".product-modal-backdrop");
	const productModalClose = document.querySelector(".product-modal-close");
	const productModalAdd = document.querySelector("#productModalAdd");
	let activeModalProduct = null;
	let modalQuantity = 1;
	let modalReturnFocus = null;

	function openProductModal(id) {
		const product = getProductById(id);
		if (!product || !productModal) return;
		activeModalProduct = product;
		modalQuantity = 1;
		modalReturnFocus = document.activeElement;
		const modalImage = document.querySelector("#productModalImage");
		modalImage.classList.remove("image-unavailable");
		modalImage.src = product.image;
		modalImage.alt = product.name;
		modalImage.onerror = () => {
			modalImage.removeAttribute("src");
			modalImage.classList.add("image-unavailable");
		};
		document.querySelector("#productModalCategory").textContent = product.category;
		document.querySelector("#productModalTitle").textContent = product.name;
		document.querySelector("#productModalDescription").textContent = product.description;
		document.querySelector("#productModalSize").textContent = `${product.subcategory} · ${product.size}`;
		document.querySelector("#productModalOffer").textContent = currency.format(product.offerPrice);
		document.querySelector("#productModalPrice").textContent = currency.format(product.price);
		document.querySelector("#productModalQuantity").textContent = "1";
		productModal.classList.add("is-open");
		productModalBackdrop.classList.add("is-visible");
		document.body.classList.add("modal-open");
		window.setTimeout(() => productModalClose?.focus(), 50);
	}

	function closeProductModal() {
		if (!productModal) return;
		productModal.classList.remove("is-open");
		productModalBackdrop.classList.remove("is-visible");
		document.body.classList.remove("modal-open");
		(modalReturnFocus || productGrid)?.focus();
		activeModalProduct = null;
	}

	productModalBackdrop?.addEventListener("click", closeProductModal);
	productModalClose?.addEventListener("click", closeProductModal);
	productModal?.querySelectorAll("[data-modal-quantity]").forEach((button) => {
		button.addEventListener("click", () => {
			modalQuantity = Math.max(1, modalQuantity + Number(button.dataset.modalQuantity));
			document.querySelector("#productModalQuantity").textContent = String(modalQuantity);
		});
	});
	productModalAdd?.addEventListener("click", () => {
		if (!activeModalProduct) return;
		addToCart(activeModalProduct.id, modalQuantity);
		showToast(`${modalQuantity} ${modalQuantity === 1 ? "unidad agregada" : "unidades agregadas"} al carrito.`);
		closeProductModal();
	});

	function setCartOpen(open) {
		if (!cartPanel || !cartBackdrop) return;
		cartPanel.classList.toggle("is-open", open);
		cartBackdrop.classList.toggle("is-visible", open);
		document.body.classList.toggle("cart-open", open);
		cartTrigger?.setAttribute("aria-expanded", String(open));
		if (open) {
			cartReturnFocus = document.activeElement;
			window.setTimeout(() => cartPanel.querySelector(".cart-close")?.focus(), 50);
		} else {
			(cartReturnFocus || cartTrigger)?.focus();
		}
	}

	cartTrigger?.addEventListener("click", () => setCartOpen(true));
	cartBackdrop?.addEventListener("click", () => setCartOpen(false));
	document.querySelectorAll(".cart-close").forEach((button) => {
		button.addEventListener("click", () => setCartOpen(false));
	});

	// Controles y reproducción automática del carrusel propio.
	document.querySelector(".carousel-control-prev")?.addEventListener("click", () => {
		showCarouselSlide(carouselIndex - 1);
		restartCarousel();
	});
	document.querySelector(".carousel-control-next")?.addEventListener("click", () => {
		showCarouselSlide(carouselIndex + 1);
		restartCarousel();
	});
	sampleIndicators.addEventListener("click", (event) => {
		const indicator = event.target.closest("[data-slide]");
		if (!indicator) return;
		showCarouselSlide(Number(indicator.dataset.slide));
		restartCarousel();
	});

	document.querySelector(".toast-close")?.addEventListener("click", () => {
		orderToast?.classList.remove("is-visible");
	});

	const heroCarousel = document.querySelector("#sample");
	heroCarousel?.addEventListener("mouseenter", () => window.clearInterval(carouselTimer));
	heroCarousel?.addEventListener("mouseleave", restartCarousel);
	heroCarousel?.addEventListener("focusin", () => window.clearInterval(carouselTimer));
	heroCarousel?.addEventListener("focusout", restartCarousel);

	document.addEventListener("keydown", (event) => {
		if (event.key === "Escape") {
			if (productModal?.classList.contains("is-open")) {
				closeProductModal();
				return;
			}
			setCartOpen(false);
			mainNavigation?.classList.remove("is-open");
			menuToggle?.classList.remove("is-open");
			menuToggle?.setAttribute("aria-expanded", "false");
		}
		if (event.key === "Tab" && productModal?.classList.contains("is-open")) {
			const focusable = [...productModal.querySelectorAll("button:not([disabled]), [tabindex]:not([tabindex='-1'])")];
			if (!focusable.length) return;
			const first = focusable[0];
			const last = focusable[focusable.length - 1];
			if (event.shiftKey && document.activeElement === first) {
				event.preventDefault();
				last.focus();
			} else if (!event.shiftKey && document.activeElement === last) {
				event.preventDefault();
				first.focus();
			}
		}
		if (event.key === "Tab" && cartPanel?.classList.contains("is-open")) {
			const focusable = [...cartPanel.querySelectorAll("button:not([disabled]), a[href], [tabindex]:not([tabindex='-1'])")]
				.filter((element) => !element.hidden);
			if (!focusable.length) return;
			const first = focusable[0];
			const last = focusable[focusable.length - 1];
			if (event.shiftKey && document.activeElement === first) {
				event.preventDefault();
				last.focus();
			} else if (!event.shiftKey && document.activeElement === last) {
				event.preventDefault();
				first.focus();
			}
		}
	});

	// --- ARRANQUE DE LA APLICACIÓN ---
	renderSampleCarousel();
	renderProducts();
	renderCart();
	restartCarousel();
})();
