import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { Link, useLocation } from "react-router-dom";
import { HelpCircle } from "lucide-react";
import { Modal } from "../../components/ui";
import { useAuth } from "../auth-context";
import { selectContextualTaskGuides } from "./task-guides";
import "./contextual-task-guides.css";

export function ContextualTaskGuides() {
  const { user } = useAuth();
  const location = useLocation();
  const guides = selectContextualTaskGuides(user, location.pathname, location.search);
  const [open, setOpen] = useState(false);
  const guide = guides[0];

  useEffect(() => setOpen(false), [location.pathname, location.search]);

  if (!guide) return null;
  return (
    <>
      <button
        className="icon-button contextual-guide-trigger"
        type="button"
        aria-label="Open this page's task guide"
        title="Page guide"
        onClick={() => setOpen(true)}
      >
        <HelpCircle aria-hidden="true" />
      </button>
      {createPortal(<Modal
        open={open}
        title={guide.title}
        description={guide.description}
        onClose={() => setOpen(false)}
        className="contextual-guide-modal"
        footer={
          <button
            className="button button--primary"
            type="button"
            onClick={() => setOpen(false)}
          >
            Close guide
          </button>
        }
      >
        <ol className="contextual-guide-steps">
          {guide.steps.map((step) => <li key={step}>{step}</li>)}
        </ol>
        {guide.destination && (
          <Link
            className="button button--secondary contextual-guide-destination"
            to={guide.destination.route}
            onClick={() => setOpen(false)}
          >
            {guide.destination.label}
          </Link>
        )}
      </Modal>, document.body)}
    </>
  );
}
