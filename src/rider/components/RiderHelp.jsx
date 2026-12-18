import "../../styles/rider/RiderFinance.css";

const topics = [
  [
    "Pickup problem",
    "Contact your assigned store manager if an order is missing, damaged or not ready."
  ],
  [
    "Customer unavailable",
    "Contact the customer using the assigned order details. Inform your store manager before returning the order."
  ],
  [
    "Delivery problem",
    "Report incorrect addresses, damaged products or failed deliveries to your store manager."
  ],
  [
    "Earnings and withdrawal",
    "Contact your store accounts manager for missing earnings or payment-related issues."
  ],
  [
    "Vehicle and documents",
    "Contact your store manager to update vehicle registration, licence or verification details."
  ],
  [
    "Emergency assistance",
    "Move to a safe location when possible. For an emergency in India, call 112."
  ],
];

export default function RiderHelp({ profile, riderId }) {
  return (
    <div className="rf-page">
      <section className="rf-card">
        <h2>Help & Support</h2>
        <p>Get assistance with your delivery work.</p>

        <div className="rf-row">
          <span>Assigned store</span>
          <strong>
            {profile?.branchId?.branchName || "Unavailable"}
          </strong>
        </div>

        <div className="rf-row">
          <span>Rider ID</span>
          <strong>{riderId || "Unavailable"}</strong>
        </div>
      </section>

      <section className="rf-card">
        <h3>How can we help?</h3>

        {topics.map(([title, description]) => (
          <details className="rf-help-topic" key={title}>
            <summary>{title}</summary>
            <p>{description}</p>
          </details>
        ))}
      </section>

      <a className="rf-emergency" href="tel:112">
        Emergency assistance — 112
      </a>
    </div>
  );
}
