import logo from "../../../../assets/app_logo_final.png";
import "./SellerTopbar.css";

export default function SellerTopbar({
  storeName,
  sellerName,
  initials,
  avatarUrl,
  onProfileClick,
}) {
  return (
    <header className="seller-topbar">
      <div className="seller-topbar-inner">
        <div className="seller-topbar-brand">
          <img src={logo} alt="" />
          <div>
            <span className="seller-topbar-brand-label">Seller Center</span>
            <strong>{storeName}</strong>
          </div>
        </div>

        <div className="seller-topbar-actions">
          <button type="button" className="seller-topbar-action" aria-label="Notifications">
            <span className="material-symbols-outlined" aria-hidden="true">notifications</span>
          </button>
          <button
            type="button"
            className="seller-topbar-profile"
            onClick={onProfileClick}
            aria-label={sellerName ? `Open ${sellerName}'s profile settings` : "Open profile settings"}
          >
            <span className="seller-topbar-profile-copy">
              <strong>{sellerName}</strong>
            </span>
            <span className="seller-topbar-avatar">
              {avatarUrl ? (
                <img src={avatarUrl} alt="" />
              ) : (
                initials
              )}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
