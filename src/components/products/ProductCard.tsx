import React from 'react';
import { Heart, ShoppingCart, Star, Eye, ShieldCheck, Briefcase, FileText } from 'lucide-react';
import { Product } from '../../types';
import { useCart } from '../../context/CartContext';
import { useWishlist } from '../../context/WishlistContext';
import { useAuth } from '../../context/AuthContext';

interface ProductCardProps {
  product: Product;
  onOpenDetails: (product: Product) => void;
  onBuyNow?: (product: Product) => void;
  onRequestQuote?: (product: Product) => void;
  isB2BMode?: boolean;
}

export const ProductCard: React.FC<ProductCardProps> = ({
  product,
  onOpenDetails,
  onBuyNow,
  onRequestQuote,
  isB2BMode = false,
}) => {
  const { addToB2CCart, addToB2BCart } = useCart();
  const { isInWishlist, toggleWishlist } = useWishlist();
  const { role, b2bBusiness } = useAuth();

  const isFavorited = isInWishlist(product.id);
  const isB2BApproved = role === 'b2b' && b2bBusiness?.status === 'approved';

  const stockStatus = product.stockStatus || (typeof product.stock === 'number' && product.stock > 0 ? 'in_stock' : 'in_stock');
  const isOutOfStock = stockStatus === 'out_of_stock';
  const isLimitedStock = stockStatus === 'limited_stock';

  const b2cMrp = Number(product.b2cMrp || 0);
  const b2cPrice = Number(product.b2cPrice || 0);
  const b2bWholesalePrice = Number(product.b2bWholesalePrice || 0);
  const b2bMoq = Number(product.b2bMoq || 10);
  const rating = typeof product.rating === 'number' && !isNaN(product.rating) ? product.rating : 4.9;
  const reviewCount = typeof product.reviewCount === 'number' && !isNaN(product.reviewCount) ? product.reviewCount : 128;
  const displayImage = Array.isArray(product.images) && product.images.length > 0 && product.images[0]
    ? product.images[0]
    : 'https://images.unsplash.com/photo-1586075010923-2dd4570fb338?auto=format&fit=crop&w=1000&q=80';

  const discountPercent = b2cMrp > b2cPrice ? Math.round(((b2cMrp - b2cPrice) / b2cMrp) * 100) : 0;
  const maxSlabDiscount = (Array.isArray(product.b2bDiscountSlabs) && product.b2bDiscountSlabs.length > 0)
    ? (product.b2bDiscountSlabs[product.b2bDiscountSlabs.length - 1]?.discountPercent ?? 25)
    : 25;

  const handleAddToCart = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isOutOfStock) return;
    if (isB2BMode) {
      addToB2BCart(product.id, b2bMoq);
    } else {
      addToB2CCart(product.id, 1);
    }
  };

  const handleBuyNow = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (isOutOfStock) return;
    if (isB2BMode) {
      addToB2BCart(product.id, b2bMoq);
    } else {
      addToB2CCart(product.id, 1);
    }
    if (onBuyNow) {
      onBuyNow(product);
    }
  };

  const handleWishlistClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    toggleWishlist(product.id);
  };

  return (
    <div
      className="card"
      onClick={() => onOpenDetails(product)}
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        padding: '0.85rem',
        borderRadius: 'var(--radius-lg)',
        border: '1px solid var(--border-color)',
        cursor: 'pointer',
        position: 'relative',
        background: '#ffffff',
        overflow: 'hidden',
        opacity: isOutOfStock ? 0.88 : 1,
      }}
    >
      {/* Top Badges & Wishlist */}
      <div
        className="km-product-card-img-wrap"
        style={{
          position: 'relative',
          width: '100%',
          aspectRatio: '1 / 1',
          borderRadius: 'var(--radius-md)',
          overflow: 'hidden',
          backgroundColor: '#F1F5F9',
          marginBottom: '0.85rem',
        }}
      >
        <img
          key={displayImage}
          src={displayImage}
          alt={product.name || 'Product'}
          loading="lazy"
          decoding="async"
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            transition: 'transform 0.4s ease',
          }}
          onMouseEnter={(e) => (e.currentTarget.style.transform = 'scale(1.05)')}
          onMouseLeave={(e) => (e.currentTarget.style.transform = 'scale(1)')}
        />

        {/* Badge Overlay */}
        <div
          style={{
            position: 'absolute',
            top: '8px',
            left: '8px',
            display: 'flex',
            flexDirection: 'column',
            gap: '4px',
            zIndex: 2,
          }}
        >
          {/* Customer-Facing Stock Status Badge (Req 65, 68, 69) */}
          {isOutOfStock ? (
            <span
              className="badge"
              style={{
                backgroundColor: '#FEE2E2',
                color: '#B91C1C',
                fontSize: '0.68rem',
                fontWeight: 800,
                border: '1px solid #FCA5A5',
              }}
            >
              Out of Stock
            </span>
          ) : isLimitedStock ? (
            <span
              className="badge"
              style={{
                backgroundColor: '#FEF3C7',
                color: '#B45309',
                fontSize: '0.68rem',
                fontWeight: 800,
                border: '1px solid #FCD34D',
              }}
            >
              ⚠ Limited Stock
            </span>
          ) : (
            <span
              className="badge"
              style={{
                backgroundColor: '#DCFCE7',
                color: '#15803D',
                fontSize: '0.68rem',
                fontWeight: 800,
                border: '1px solid #86EFAC',
              }}
            >
              ✓ In Stock
            </span>
          )}

          {product.isBestSeller && (
            <span className="badge badge-amber" style={{ fontSize: '0.65rem', fontWeight: 800 }}>
              ★ Best Seller
            </span>
          )}
          {product.isNewArrival && (
            <span className="badge badge-purple" style={{ fontSize: '0.65rem', fontWeight: 800 }}>
              New Launch
            </span>
          )}
          {!isB2BMode && discountPercent > 0 && (
            <span className="badge badge-green" style={{ fontSize: '0.65rem', fontWeight: 800 }}>
              {discountPercent}% OFF
            </span>
          )}
        </div>

        {/* Wishlist Button */}
        <button
          onClick={handleWishlistClick}
          style={{
            position: 'absolute',
            top: '8px',
            right: '8px',
            zIndex: 2,
            width: '32px',
            height: '32px',
            borderRadius: '50%',
            background: 'rgba(255, 255, 255, 0.9)',
            boxShadow: '0 2px 6px rgba(0,0,0,0.1)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
          title={isFavorited ? 'Remove from wishlist' : 'Add to wishlist'}
        >
          <Heart size={16} color={isFavorited ? '#E11D48' : '#64748B'} fill={isFavorited ? '#E11D48' : 'none'} />
        </button>
      </div>

      {/* Product Information */}
      <div style={{ display: 'flex', flexDirection: 'column', flexGrow: 1 }}>
        {/* Category & Rating */}
        <div className="flex items-center justify-between gap-2" style={{ marginBottom: '0.35rem' }}>
          <span style={{ fontSize: '0.72rem', color: 'var(--slate-500)', fontWeight: 600 }}>
            {product.category || 'Sustainable Paper'}
          </span>
          <div className="flex items-center gap-1" style={{ fontSize: '0.75rem', fontWeight: 700, color: '#D97706' }}>
            <Star size={13} fill="#D97706" />
            <span>{rating.toFixed(1)}</span>
            <span style={{ color: 'var(--slate-400)', fontWeight: 400 }}>({reviewCount})</span>
          </div>
        </div>

        {/* Title */}
        <h4
          style={{
            fontSize: '0.98rem',
            fontWeight: 700,
            lineHeight: '1.3',
            color: 'var(--slate-900)',
            marginBottom: '0.4rem',
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}
        >
          {product.name}
        </h4>

        {/* Short Tagline */}
        <p
          style={{
            fontSize: '0.78rem',
            color: 'var(--slate-500)',
            lineHeight: '1.4',
            marginBottom: '0.75rem',
            display: '-webkit-box',
            WebkitLineClamp: 2,
            WebkitBoxOrient: 'vertical',
            overflow: 'hidden',
          }}
        >
          {product.tagline}
        </p>

        {/* Price Section */}
        <div style={{ marginTop: 'auto', paddingTop: '0.5rem', borderTop: '1px solid var(--border-subtle)' }}>
          {isB2BMode ? (
            /* B2B Pricing Display */
            <div>
              {isB2BApproved ? (
                <div>
                  <div className="flex items-baseline gap-2">
                    <span style={{ fontSize: '1.15rem', fontWeight: 800, color: 'var(--slate-900)' }}>
                      ₹{b2bWholesalePrice.toLocaleString('en-IN')}*
                    </span>
                    <span style={{ fontSize: '0.75rem', color: 'var(--slate-500)' }}>/ unit (excl. GST)*</span>
                  </div>
                  <div className="flex items-center gap-2" style={{ marginTop: '0.2rem' }}>
                    <span className="badge badge-amber" style={{ fontSize: '0.68rem' }}>
                      MOQ: {b2bMoq} Units
                    </span>
                    <span style={{ fontSize: '0.72rem', color: 'var(--emerald-600)', fontWeight: 600 }}>
                      Bulk tiers up to {maxSlabDiscount}% off*
                    </span>
                  </div>
                  <div style={{ fontSize: '0.65rem', color: '#64748B', marginTop: '0.15rem', fontStyle: 'italic' }}>
                    *Illustrative example only • Terms Apply
                  </div>
                </div>
              ) : (
                <div
                  style={{
                    background: 'var(--slate-50)',
                    border: '1px dashed var(--slate-300)',
                    borderRadius: 'var(--radius-sm)',
                    padding: '0.4rem 0.6rem',
                    textAlign: 'center',
                  }}
                >
                  <div style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--slate-700)' }}>
                    Wholesale Price Protected
                  </div>
                  <div style={{ fontSize: '0.68rem', color: 'var(--slate-500)' }}>
                    Login as verified business to reveal wholesale pricing & MOQs
                  </div>
                </div>
              )}
            </div>
          ) : (
            /* B2C Consumer Pricing */
            <div>
              <div className="flex items-baseline gap-2">
                <span style={{ fontSize: '1.25rem', fontWeight: 800, color: 'var(--slate-900)' }}>
                  ₹{b2cPrice.toLocaleString('en-IN')}*
                </span>
                <span style={{ fontSize: '0.82rem', color: 'var(--slate-400)', textDecoration: 'line-through' }}>
                  ₹{b2cMrp.toLocaleString('en-IN')}*
                </span>
              </div>
              <div style={{ fontSize: '0.68rem', color: 'var(--slate-500)', marginTop: '0.1rem' }}>
                Inclusive of 18% GST (HSN: {product.hsn || '48025610'})
              </div>
              <div style={{ fontSize: '0.65rem', color: '#64748B', marginTop: '0.15rem', fontStyle: 'italic' }}>
                *Illustrative example only • Terms Apply
              </div>
            </div>
          )}

          {/* Action Buttons */}
          <div className="flex flex-col gap-1.5" style={{ marginTop: '0.75rem' }}>
            {isOutOfStock ? (
              <button
                disabled
                className="btn btn-sm"
                style={{
                  background: '#F1F5F9',
                  color: '#94A3B8',
                  border: '1px solid #E2E8F0',
                  cursor: 'not-allowed',
                  fontSize: '0.82rem',
                  padding: '0.5rem 0.75rem',
                  fontWeight: 700,
                }}
              >
                Out of Stock
              </button>
            ) : isB2BMode ? (
              <>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={handleAddToCart}
                    className="btn btn-outline-b2b btn-sm flex-1"
                    style={{ fontSize: '0.78rem', padding: '0.45rem 0.5rem', fontWeight: 700 }}
                    title={`Add minimum order quantity (${b2bMoq}) to B2B cart`}
                  >
                    <ShoppingCart size={13} /> Add MOQ ({b2bMoq})
                  </button>
                  <button
                    onClick={handleBuyNow}
                    className="btn btn-b2b btn-sm flex-1"
                    style={{ fontSize: '0.78rem', padding: '0.45rem 0.5rem', fontWeight: 700 }}
                    title="Buy now at listed wholesale price via online checkout"
                  >
                    ⚡ Buy Now
                  </button>
                </div>
                <button
                  onClick={(e) => {
                    e.stopPropagation();
                    if (onRequestQuote) onRequestQuote(product);
                  }}
                  className="btn btn-sm"
                  style={{
                    fontSize: '0.74rem',
                    padding: '0.35rem 0.6rem',
                    background: 'rgba(245, 158, 11, 0.1)',
                    color: '#D97706',
                    border: '1px dashed rgba(245, 158, 11, 0.4)',
                    fontWeight: 700,
                    width: '100%',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '0.35rem',
                  }}
                  title="Need higher volume or special negotiated rate? Submit an RFQ"
                >
                  <FileText size={13} /> Request Bulk Quote / Lower Price
                </button>
              </>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  onClick={handleAddToCart}
                  className="btn btn-outline btn-sm flex-1"
                  style={{ fontSize: '0.82rem', padding: '0.5rem 0.75rem' }}
                >
                  <ShoppingCart size={15} /> Add to Cart
                </button>
                <button
                  onClick={handleBuyNow}
                  className="btn btn-primary btn-sm flex-1"
                  style={{ fontSize: '0.82rem', padding: '0.5rem 0.75rem' }}
                >
                  Buy Now
                </button>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
