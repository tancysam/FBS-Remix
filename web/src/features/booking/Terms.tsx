import { ChevronRight } from "lucide-react";
import { Checkbox } from "../../ui/kit";

const mail = (address: string) => (
  <a className="font-medium text-brand underline" href={`mailto:${address}`}>
    {address}
  </a>
);

/**
 * SMU's acknowledgement and declaration for booking a facility, word for word
 * as FBS shows it on its own confirm step. Nothing is sent to FBS until it is
 * accepted; it is checked here only, since FBS's booking request has no field for it.
 */
export function TermsDeclaration({ accepted, onChange }: { accepted: boolean; onChange: (accepted: boolean) => void }) {
  return (
    <section aria-labelledby="terms-heading" data-tour="terms" className="flex flex-col gap-3 rounded-panel border border-line px-3 py-3">
      <h4 id="terms-heading" className="text-sm font-semibold">
        Acknowledgement and declaration
      </h4>

      <details className="group rounded-inner bg-surface-2 px-3 py-2 text-[13px]">
        <summary className="flex min-h-8 cursor-pointer items-center gap-1.5 font-medium text-ink-2 select-none">
          <ChevronRight className="size-4 shrink-0 transition-transform group-open:rotate-90" aria-hidden />
          Read the terms
        </summary>
        <div className="mt-2 flex flex-col gap-2 text-ink">
          <p>
            For booking of Exe. Seminar Rooms / Foyers / Function Rooms / MRA / U-Lounge in Admin Building beyond 7pm during weekdays and weekends,
            please kindly submit aircon extension requests.
          </p>
          <p>
            SMU staff/students are given the privilege to book and use the common facilities in SMU campus for University related functions and
            school activities (i.e. internal events).
          </p>
          <p>
            Staff/students who intend to book facilities for non-University activities (i.e. external events) are required to approach Leasing
            Business, Office of Campus Infrastructure and Services (LB-OCIS, email: {mail("leasing@smu.edu.sg")}/{mail("conference@smu.edu.sg")}) or{" "}
            {mail("carpark@smu.edu.sg")} for any major events at SMU Halls, MRA and NAKA if the event is anticipated to have more than 20 attendees
            who may park at Admin building, or more than 50 attendees who may park at LKCSB or YPHSL carparks in order to make arrangements for
            season users.
          </p>
          <p>
            For AV system usage in MRA, NAKA, SMU Halls and other event spaces, kindly submit your request through the online form at{" "}
            <a className="font-medium text-brand underline" href="https://smu.sg/TSSevent" target="_blank" rel="noreferrer">
              https://smu.sg/TSSevent
            </a>{" "}
            at least 5 working days before the event. Should you have any enquiries, please contact {mail("helpdesk@smu.edu.sg")}. Events with VIP
            attendance must be indicated in the form.
          </p>
          <p>
            Any booking and use of SMU facilities for external events without proper approval is prohibited. By proceeding with this
            confirmation, I acknowledge the above terms of use for the booking of the facilities.
          </p>
          <p>I declare that my booking is for</p>
          <p>(a) internal event; OR,</p>
          <p>(b) external event, for which I shall submit the sponsorship form to LB shortly.</p>
          <p>
            Notes: There are no tables and chairs provided for SOSS/CIS Event Lobby. Staff/students shall make their own external arrangement for
            such provision.
          </p>
        </div>
      </details>

      <Checkbox label="I have read and accept the terms of use" checked={accepted} onChange={onChange} />
    </section>
  );
}
