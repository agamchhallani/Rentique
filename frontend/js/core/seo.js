(function (root) {
    'use strict';

    const SITE_NAME = 'Rentique — The Curated Sharing Network';
    const DEFAULT_IMAGE = '/images/rentique-logo.jpg';

    function upsertMeta(attrName, attrValue, content) {
        if (!content || typeof document === 'undefined') return;
        let el = document.head.querySelector(`meta[${attrName}="${attrValue}"]`);
        if (!el) {
            el = document.createElement('meta');
            el.setAttribute(attrName, attrValue);
            document.head.appendChild(el);
        }
        el.setAttribute('content', content);
    }

    function upsertCanonical(url) {
        if (!url || typeof document === 'undefined') return;
        let link = document.head.querySelector('link[rel="canonical"]');
        if (!link) {
            link = document.createElement('link');
            link.setAttribute('rel', 'canonical');
            document.head.appendChild(link);
        }
        link.setAttribute('href', url);
    }

    function injectJsonLd(id, schemaObj) {
        if (!schemaObj || typeof document === 'undefined') return;
        let script = document.getElementById(id);
        if (!script) {
            script = document.createElement('script');
            script.type = 'application/ld+json';
            script.id = id;
            document.head.appendChild(script);
        }
        script.textContent = JSON.stringify(schemaObj);
    }

    function getCleanCanonicalUrl() {
        const path = window.location.pathname.replace(/index\.html$/, '').replace(/\.html$/, '') || '/';
        return `${window.location.origin}${path}`;
    }

    function initPageSeo() {
        if (typeof document === 'undefined' || !window.location) return;
        const canonicalUrl = getCleanCanonicalUrl();
        const title = document.title || SITE_NAME;
        const descEl = document.head.querySelector('meta[name="description"]');
        const description = descEl ? descEl.getAttribute('content') : 'Discover, rent, and share curated luxury equipment for every occasion.';
        const imageUrl = `${window.location.origin}${DEFAULT_IMAGE}`;

        upsertCanonical(canonicalUrl);
        upsertMeta('property', 'og:site_name', 'Rentique');
        upsertMeta('property', 'og:type', window.location.pathname.includes('/product') ? 'product' : 'website');
        upsertMeta('property', 'og:title', title);
        upsertMeta('property', 'og:description', description);
        upsertMeta('property', 'og:url', canonicalUrl);
        upsertMeta('property', 'og:image', imageUrl);
        upsertMeta('name', 'twitter:card', 'summary_large_image');
        upsertMeta('name', 'twitter:title', title);
        upsertMeta('name', 'twitter:description', description);
        upsertMeta('name', 'twitter:image', imageUrl);

        const path = window.location.pathname;
        if (path === '/' || path === '/index.html') {
            injectJsonLd('rentique-website-ld', {
                '@context': 'https://schema.org',
                '@type': 'WebSite',
                name: 'Rentique',
                alternateName: 'RentFlow Luxe',
                url: window.location.origin,
                potentialAction: {
                    '@type': 'SearchAction',
                    target: `${window.location.origin}/products?search={search_term_string}`,
                    'query-input': 'required name=search_term_string'
                }
            });
            injectJsonLd('rentique-org-ld', {
                '@context': 'https://schema.org',
                '@type': 'Organization',
                name: 'Rentique Technologies Inc.',
                url: window.location.origin,
                logo: imageUrl
            });
        } else if (path.includes('products') || path.includes('categories') || path.includes('occasions')) {
            injectJsonLd('rentique-collection-ld', {
                '@context': 'https://schema.org',
                '@type': 'CollectionPage',
                name: title,
                description: description,
                url: canonicalUrl
            });
        }
    }

    function setProductSchema(product) {
        if (!product || typeof document === 'undefined') return;
        const canonicalUrl = getCleanCanonicalUrl();
        const dailyRate = Number(product.dailyRate || product.price || 0);
        const image = product.imageUrl || `${window.location.origin}${DEFAULT_IMAGE}`;
        const desc = product.description || `Rent ${product.name} on Rentique with verified availability and deposit escrow.`;

        upsertMeta('name', 'description', desc.slice(0, 160));
        upsertMeta('property', 'og:title', `${product.name} • Rentique`);
        upsertMeta('property', 'og:description', desc.slice(0, 160));
        upsertMeta('property', 'og:image', image);
        upsertMeta('name', 'twitter:title', `${product.name} • Rentique`);
        upsertMeta('name', 'twitter:description', desc.slice(0, 160));
        upsertMeta('name', 'twitter:image', image);

        injectJsonLd('rentique-product-ld', {
            '@context': 'https://schema.org',
            '@type': 'Product',
            name: product.name,
            sku: product.sku || String(product.id || product._id || ''),
            category: product.category || 'Rental Equipment',
            description: desc,
            image: [image],
            offers: {
                '@type': 'Offer',
                url: canonicalUrl,
                priceCurrency: 'INR',
                price: dailyRate,
                availability: (product.availableUnits || product.stockCount || 1) > 0
                    ? 'https://schema.org/InStock'
                    : 'https://schema.org/OutOfStock'
            }
        });

        injectJsonLd('rentique-breadcrumb-ld', {
            '@context': 'https://schema.org',
            '@type': 'BreadcrumbList',
            itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Home', item: `${window.location.origin}/` },
                { '@type': 'ListItem', position: 2, name: 'Rentals', item: `${window.location.origin}/products` },
                { '@type': 'ListItem', position: 3, name: product.name, item: canonicalUrl }
            ]
        });
    }

    if (typeof document !== 'undefined') {
        if (document.readyState === 'loading') {
            document.addEventListener('DOMContentLoaded', initPageSeo);
        } else {
            initPageSeo();
        }
    }

    root.RentiqueSEO = {
        initPageSeo,
        setProductSchema
    };
}(typeof self !== 'undefined' ? self : this));
