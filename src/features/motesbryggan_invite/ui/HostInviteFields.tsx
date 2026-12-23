import React from 'react';
import { InvitePurpose, MeetingMode, InviteAudience, GoteborgArea, InviteLanguage, INVITE_PURPOSES, INVITE_AUDIENCES, GOTEBORG_AREAS, MEETING_MODES } from '../contracts/inviteSchema';
import { HostInviteDraft } from '../utils/hostFlowHelpers';
import { getLocalizedDomainLabels } from '../utils/i18nDomainLabels';

export interface HostInviteFieldsProps {
  draft: HostInviteDraft;
  language?: InviteLanguage;
  onChange: (updatedDraft: HostInviteDraft) => void;
}

const toInputStr = (ts: number): string => {
  const d = new Date(ts);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
};

const toTs = (localStr: string): number => {
  const [d, t] = localStr.split('T');
  if (!d || !t) return Date.now();
  const [Yr, M, Dy] = d.split('-').map(Number);
  const [H, Min] = t.split(':').map(Number);
  return new Date(Yr, M - 1, Dy, H, Min, 0).getTime();
};

export const HostInviteFields: React.FC<HostInviteFieldsProps> = ({ draft, language = 'sv', onChange }) => {
  const labels = getLocalizedDomainLabels(language);
  return (
    <div className="flex flex-col gap-3 p-3 border rounded text-sm">
      <div>
        <label htmlFor="mode-select" className="font-semibold block mb-1">Mötesform</label>
        <select id="mode-select" value={draft.meetingMode} onChange={(e) => onChange({ ...draft, meetingMode: e.target.value as MeetingMode })} className="w-full p-1.5 border rounded">
          {MEETING_MODES.map((m) => <option key={m} value={m}>{labels.meetingModes[m]}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="purpose-select" className="font-semibold block mb-1">Syfte</label>
        <select id="purpose-select" value={draft.purpose} onChange={(e) => onChange({ ...draft, purpose: e.target.value as InvitePurpose })} className="w-full p-1.5 border rounded">
          {INVITE_PURPOSES.map((p) => <option key={p} value={p}>{labels.purposes[p]}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="area-select" className="font-semibold block mb-1">Församlingsområde</label>
        <select id="area-select" value={draft.area} onChange={(e) => onChange({ ...draft, area: e.target.value as GoteborgArea })} className="w-full p-1.5 border rounded">
          {GOTEBORG_AREAS.map((a) => <option key={a} value={a}>{a}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="audience-select" className="font-semibold block mb-1">Sällskapskrav</label>
        <select id="audience-select" value={draft.audience} onChange={(e) => onChange({ ...draft, audience: e.target.value as InviteAudience })} className="w-full p-1.5 border rounded">
          {INVITE_AUDIENCES.map((au) => <option key={au} value={au}>{labels.audiences[au]}</option>)}
        </select>
      </div>
      <div>
        <label htmlFor="general-spot-input" className="font-semibold block mb-1">Allmän plats (valfritt)</label>
        <input id="general-spot-input" type="text" value={draft.generalSpot || ''} onChange={(e) => onChange({ ...draft, generalSpot: e.target.value })} placeholder="T.ex. Kortedala Torg" className="w-full p-1.5 border rounded" />
      </div>
      <div>
        <label htmlFor="host-label-input" className="font-semibold block mb-1">Värdnamn / Etikett</label>
        <input id="host-label-input" type="text" value={draft.hostLabel} onChange={(e) => onChange({ ...draft, hostLabel: e.target.value })} placeholder="T.ex. Äldste Svensson" className="w-full p-1.5 border rounded" />
      </div>
      <div>
        <label htmlFor="greeting-textarea" className="font-semibold block mb-1">Hälsning till gästen</label>
        <textarea id="greeting-textarea" value={draft.greeting} onChange={(e) => onChange({ ...draft, greeting: e.target.value })} placeholder="Skriv en varm hälsning..." className="w-full p-1.5 border rounded h-16" />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <div>
          <label htmlFor="starts-at-input" className="font-semibold block mb-1">Starttid</label>
          <input id="starts-at-input" type="datetime-local" value={toInputStr(draft.startsAtMs)} onChange={(e) => { const ts = toTs(e.target.value); if (!isNaN(ts)) onChange({ ...draft, startsAtMs: ts }); }} className="w-full p-1.5 border rounded" />
        </div>
        <div>
          <label htmlFor="expires-at-input" className="font-semibold block mb-1">Sluttid</label>
          <input id="expires-at-input" type="datetime-local" value={toInputStr(draft.expiresAtMs)} onChange={(e) => { const ts = toTs(e.target.value); if (!isNaN(ts)) onChange({ ...draft, expiresAtMs: ts }); }} className="w-full p-1.5 border rounded" />
        </div>
      </div>
    </div>
  );
};
