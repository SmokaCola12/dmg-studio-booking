import { toast } from 'sonner';
import { Copy } from 'lucide-react';

/** The big booking code with a Copy button. Used on the ticket and on the "receipt sent" page. */
export function CodeCard({ code, color }) {
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      toast.success('Booking code copied');
    } catch {
      toast(`Your booking code is ${code}`);
    }
  };

  return (
    <div className="ticket-top" style={{ '--room': color }}>
      <div>
        <span className="ticket-code-label">Booking code</span>
        <span className="ticket-code">{code}</span>
      </div>
      <button type="button" className="btn btn-outline btn-sm" onClick={copy}>
        <Copy /> Copy code
      </button>
    </div>
  );
}

/** The same code card standing on its own (not inside a booking ticket). */
export function CodeCardStandalone({ code, color }) {
  return (
    <div className="ticket ticket-solo">
      <CodeCard code={code} color={color} />
    </div>
  );
}
