import { useState } from "react";
import { getFunctions, httpsCallable } from "firebase/functions";
import { Link } from "react-router-dom";
import BottomNav from "../../BottomNavigationBar/BottomNav.jsx";
import TopBar from "../TopBar.jsx";
import { useAuth } from "../../../../context/AuthContext";
import { app } from "../../../firebase";
import "./CustomerServicePage.css";

const concernTypes = [
  "Account access",
  "Payments and wallet",
  "Gem points and transactions",
  "Referrals and commissions",
  "Marketplace orders",
  "Technical issue",
  "Other",
];

export default function CustomerServicePage() {
  const { role } = useAuth();
  const [concernType, setConcernType] = useState("");
  const [description, setDescription] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [ticketId, setTicketId] = useState("");
  const isAdmin = role === "admin";

  const handleSubmit = async (event) => {
    event.preventDefault();
    if (isSubmitting) return;

    const trimmedDescription = description.trim();
    if (!concernType || !trimmedDescription) {
      setError("Choose a concern type and enter a description.");
      return;
    }

    setError("");
    setIsSubmitting(true);

    try {
      const submitCustomerServiceTicket = httpsCallable(
        getFunctions(app, "asia-southeast1"),
        "submitCustomerServiceTicket",
      );
      const { data } = await submitCustomerServiceTicket({
        concernType,
        description: trimmedDescription,
      });

      if (typeof data?.ticketId !== "string" || !data.ticketId) {
        throw new Error("The ticket was submitted but no reference number was returned.");
      }

      setTicketId(data.ticketId);
    } catch (submitError) {
      setError(submitError?.message || "Unable to submit your ticket. Please try again.");
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubmitAnother = () => {
    setTicketId("");
    setConcernType("");
    setDescription("");
    setError("");
  };

  return (
    <div className="customer-service-root">
      <TopBar userRole={isAdmin ? "Administrator" : "Member"} />
      <main className="customer-service-content">
        <Link className="customer-service-back" to={isAdmin ? "/admin" : "/dashboard"}>
          <span className="material-symbols-outlined" aria-hidden="true">arrow_back</span>
          Back to dashboard
        </Link>

        <header className="customer-service-page-header">
          <p className="customer-service-eyebrow">Support center</p>
          <h1>Customer Service</h1>
          <p>Tell us what you need help with and our team will follow up.</p>
        </header>

        {ticketId ? (
          <section className="customer-service-card customer-service-success" role="status" aria-live="polite">
            <div className="customer-service-success-icon" aria-hidden="true">
              <span className="material-symbols-outlined">check_circle</span>
            </div>
            <p className="customer-service-eyebrow">Ticket submitted</p>
            <h2>Thanks for reaching out.</h2>
            <p className="customer-service-success-copy">
              Your ticket has been recorded, and our team will receive an email notification shortly.
              Keep this reference number for your records.
            </p>
            <div className="customer-service-ticket-reference">
              <span>Ticket reference</span>
              <strong>{ticketId}</strong>
            </div>
            <button
              className="customer-service-secondary-button"
              type="button"
              onClick={handleSubmitAnother}
            >
              Submit another ticket
            </button>
          </section>
        ) : (
          <section className="customer-service-card">
            <div className="customer-service-card-header">
              <span className="customer-service-card-icon material-symbols-outlined" aria-hidden="true">
                support_agent
              </span>
              <div>
                <h2>Submit a support ticket</h2>
                <p>Choose the closest topic and describe the issue in detail.</p>
              </div>
            </div>

            <form className="customer-service-form" onSubmit={handleSubmit}>
              <div className="customer-service-field">
                <label htmlFor="customer-service-concern">Type of concern</label>
                <select
                  id="customer-service-concern"
                  value={concernType}
                  onChange={(event) => {
                    setConcernType(event.target.value);
                    setError("");
                  }}
                  required
                  disabled={isSubmitting}
                >
                  <option value="">Select a concern</option>
                  {concernTypes.map((concern) => (
                    <option key={concern} value={concern}>{concern}</option>
                  ))}
                </select>
              </div>

              <div className="customer-service-field">
                <label htmlFor="customer-service-description">Description</label>
                <textarea
                  id="customer-service-description"
                  value={description}
                  onChange={(event) => {
                    setDescription(event.target.value);
                    setError("");
                  }}
                  placeholder="Share the details that will help us understand and resolve your concern."
                  rows={6}
                  maxLength={2000}
                  required
                  disabled={isSubmitting}
                />
                <div className="customer-service-field-footer">
                  <span>Do not include your password or PIN.</span>
                  <span>{description.length}/2000</span>
                </div>
              </div>

              {error && <p className="customer-service-error" role="alert">{error}</p>}

              <button
                className="customer-service-submit"
                type="submit"
                disabled={isSubmitting || !concernType || !description.trim()}
                aria-busy={isSubmitting}
              >
                {isSubmitting ? (
                  <>
                    <span className="material-symbols-outlined customer-service-spinner" aria-hidden="true">
                      progress_activity
                    </span>
                    Submitting ticket...
                  </>
                ) : (
                  <>
                    <span className="material-symbols-outlined" aria-hidden="true">send</span>
                    Submit Ticket
                  </>
                )}
              </button>
            </form>
          </section>
        )}
      </main>
      <BottomNav activeItem="" variant={isAdmin ? "admin" : "member"} />
    </div>
  );
}
