/**
 * HYPE E-Commerce - Product Detail Page (PDP) & Live SEO Controller
 * Handles dynamic product metadata injection, Open Graph, Twitter Cards, Canonical URLs & robots directives.
 */
(function () {
  'use strict';

  function injectProductSeo(product) {
    if (!product) return;

    const seo = product.seo || {};
    const productName = product.name || product.title || 'HYPE Streetwear';
    const productDesc = product.description && product.description.trim()
      ? product.description.trim()
      : 'Wear Your Own Hype - Premium Streetwear and Exclusives.';

    // 1. Meta Title & Document Title
    const finalTitle = seo.metaTitle && seo.metaTitle.trim()
      ? seo.metaTitle.trim()
      : `${productName} | HYPE`;
    document.title = finalTitle;

    function setMeta(nameAttr, nameVal, content) {
      if (!content) return;
      let el = document.querySelector(`meta[${nameAttr}="${nameVal}"]`);
      if (!el) {
        el = document.createElement('meta');
        el.setAttribute(nameAttr, nameVal);
        document.head.appendChild(el);
      }
      el.setAttribute('content', content);
    }

    function setLink(rel, href) {
      if (!href) return;
      let el = document.querySelector(`link[rel="${rel}"]`);
      if (!el) {
        el = document.createElement('link');
        el.setAttribute('rel', rel);
        document.head.appendChild(el);
      }
      el.setAttribute('href', href);
    }

    // 2. Meta Description
    const finalDesc = seo.metaDescription && seo.metaDescription.trim()
      ? seo.metaDescription.trim()
      : productDesc;
    setMeta('name', 'description', finalDesc);

    // 3. Meta Keywords
    let finalKeywords = '';
    if (Array.isArray(seo.keywords) && seo.keywords.length > 0) {
      finalKeywords = seo.keywords.join(', ');
    } else if (typeof seo.keywords === 'string' && seo.keywords.trim()) {
      finalKeywords = seo.keywords.trim();
    } else {
      finalKeywords = `${productName}, HYPE streetwear, oversized tee, streetwear fashion, drops`;
    }
    setMeta('name', 'keywords', finalKeywords);

    // 4. Meta Robots (noIndex toggle)
    const robotsContent = seo.noIndex === true ? 'noindex, nofollow' : 'index, follow';
    setMeta('name', 'robots', robotsContent);

    // 5. Canonical URL
    const origin = (typeof window !== 'undefined' && window.location && window.location.origin) || 'https://hype.store';
    const canonicalHref = seo.canonicalUrl && seo.canonicalUrl.trim()
      ? seo.canonicalUrl.trim()
      : `${origin}/products.html?slug=${encodeURIComponent(product.slug || product._id)}`;
    setLink('canonical', canonicalHref);

    // 6. Open Graph & Twitter Cards
    const rawOgImage = seo.ogImage && seo.ogImage.trim()
      ? seo.ogImage.trim()
      : (product.images && product.images[0] ? product.images[0] : (product.image || 'assets/images/logo.png'));
    const fullOgImage = rawOgImage.startsWith('http')
      ? rawOgImage
      : `${origin}/${rawOgImage.replace(/^\.\.\//, '').replace(/^\//, '')}`;

    setMeta('property', 'og:title', finalTitle);
    setMeta('property', 'og:description', finalDesc);
    setMeta('property', 'og:image', fullOgImage);
    setMeta('property', 'og:url', canonicalHref);
    setMeta('property', 'og:type', 'product');
    setMeta('property', 'og:site_name', 'HYPE');

    setMeta('name', 'twitter:card', 'summary_large_image');
    setMeta('name', 'twitter:title', finalTitle);
    setMeta('name', 'twitter:description', finalDesc);
    setMeta('name', 'twitter:image', fullOgImage);
  }

  // Expose globally
  window.HypeProductSEO = {
    inject: injectProductSeo,
  };
})();
