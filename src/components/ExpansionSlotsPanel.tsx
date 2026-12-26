import {
  Check,
  ChevronDown,
  ChevronUp,
  Copy,
  ExternalLink,
  Mail,
  Plus,
  Trash2,
  UploadCloud,
  X,
} from 'lucide-react';
import {useState} from 'react';
import {copyTextToClipboard} from '../lib/clipboard';
import {
  AGENCY_PRESETS,
  buildPermissionEmail,
  PERMISSION_STATUS_META,
  SLOT_CATEGORY_META,
  type ExpansionSlot,
  type PermissionStatus,
  type SlotCategory,
} from '../lib/expansionSlots';

interface ExpansionSlotsPanelProps {
  slots: ExpansionSlot[];
  onAddSlot: (partial: Omit<ExpansionSlot, 'id' | 'createdAt'>) => void;
  onUpdateSlot: (id: string, patch: Partial<ExpansionSlot>) => void;
  onDeleteSlot: (id: string) => void;
  onLoadIntoCustomLayer?: (suggestedName: string, suggestedColor: string) => void;
  defaultOpen?: boolean;
}

const SLOT_CATEGORIES = Object.keys(SLOT_CATEGORY_META) as SlotCategory[];
const STATUS_OPTIONS: PermissionStatus[] = [
  'not_started',
  'waiting_permission',
  'terms_review',
  'approved_ready',
];

export function ExpansionSlotsPanel({
  slots,
  onAddSlot,
  onUpdateSlot,
  onDeleteSlot,
  onLoadIntoCustomLayer,
  defaultOpen = false,
}: ExpansionSlotsPanelProps) {
  const [sectionOpen, setSectionOpen] = useState(defaultOpen);
  const [showAddForm, setShowAddForm] = useState(false);
  const [openSlotId, setOpenSlotId] = useState<string | null>(null);
  const [filterStatus, setFilterStatus] = useState<'all' | PermissionStatus>('all');

  const [newName, setNewName] = useState('');
  const [newCategory, setNewCategory] = useState<SlotCategory>('transit_rail');
  const [newAgency, setNewAgency] = useState('');
  const [newRegion, setNewRegion] = useState('');
  const [newPortalUrl, setNewPortalUrl] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newStatus, setNewStatus] = useState<PermissionStatus>('not_started');

  const waitingCount = slots.filter((s) => s.status === 'waiting_permission').length;
  const approvedCount = slots.filter((s) => s.status === 'approved_ready').length;

  const filtered =
    filterStatus === 'all' ? slots : slots.filter((s) => s.status === filterStatus);

  const handleApplyPreset = (presetIndex: number) => {
    const preset = AGENCY_PRESETS[presetIndex];
    if (!preset) return;
    setNewName(preset.name);
    setNewCategory(preset.category);
    setNewAgency(preset.agency);
    setNewRegion(preset.region);
    setNewPortalUrl(preset.portalUrl);
    setNewStatus('not_started');
  };

  const handleCreateSlot = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = newName.trim() || `${SLOT_CATEGORY_META[newCategory].label} slot`;
    onAddSlot({
      name: cleanName,
      category: newCategory,
      agency: newAgency.trim() || 'Set local agency',
      region: newRegion.trim() || 'Your local area',
      portalUrl: newPortalUrl.trim(),
      contactEmail: newEmail.trim(),
      status: newStatus,
      requestedAt: newStatus === 'waiting_permission' ? new Date().toISOString().slice(0, 10) : '',
      requiredAttribution: '',
      notes: '',
    });
    setNewName('');
    setNewAgency('');
    setNewRegion('');
    setNewPortalUrl('');
    setNewEmail('');
    setNewStatus('not_started');
    setShowAddForm(false);
  };

  const [copiedState, setCopiedState] = useState<{id: string; ok: boolean} | null>(null);

  const handleCopyEmail = async (slot: ExpansionSlot) => {
    const mail = buildPermissionEmail({
      agency: slot.agency,
      datasetName: slot.name,
      region: slot.region,
      dataTypeHint: SLOT_CATEGORY_META[slot.category].dataTypeHint,
    });
    const fullText = `Subject: ${mail.subject}\n\n${mail.body}`;
    const ok = await copyTextToClipboard(fullText);
    setCopiedState({id: slot.id, ok});
    window.setTimeout(() => setCopiedState((cur) => (cur?.id === slot.id ? null : cur)), 2500);
  };

  return (
    <section
      aria-labelledby="expansion-slots-heading"
      className="rounded-xl border border-[#c8c5bc] bg-white"
    >
      <button
        type="button"
        onClick={() => setSectionOpen((open) => !open)}
        aria-expanded={sectionOpen}
        className="flex min-h-[48px] w-full items-center justify-between gap-2 px-3 py-2.5 text-left"
      >
        <div className="min-w-0">
          <h3 id="expansion-slots-heading" className="text-xs font-semibold text-[#1a2026]">
            Local transit &amp; layer expansion slots ({slots.length})
          </h3>
          <p className="mt-0.5 text-[11px] text-[#525c66]">
            {waitingCount} waiting on permission · {approvedCount} received · unlimited slots
          </p>
        </div>
        {sectionOpen ? (
          <ChevronUp className="h-4 w-4 shrink-0 text-[#525c66]" aria-hidden="true" />
        ) : (
          <ChevronDown className="h-4 w-4 shrink-0 text-[#525c66]" aria-hidden="true" />
        )}
      </button>

      {sectionOpen && (
        <div className="space-y-3 border-t border-[#e4e1d9] p-3">
          <p className="text-[11px] leading-snug text-[#525c66]">
            Track permission requests for local trains, buses, zoning, floodplains, utilities, or
            truck routes across as many cities and agencies as you need. Generate ready-to-send
            permission emails inside any slot.
          </p>

          {/* Filter pills + Add slot button */}
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <div className="flex flex-wrap gap-1">
              {(
                [
                  {id: 'all', label: 'All'},
                  {id: 'waiting_permission', label: 'Waiting'},
                  {id: 'terms_review', label: 'Review'},
                  {id: 'not_started', label: 'Open'},
                  {id: 'approved_ready', label: 'Approved'},
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setFilterStatus(opt.id)}
                  aria-pressed={filterStatus === opt.id}
                  className={`min-h-[28px] rounded-md border px-2 text-[10.5px] font-semibold transition-colors ${
                    filterStatus === opt.id
                      ? 'border-[#1f4e5f] bg-[#1f4e5f] text-white'
                      : 'border-[#c8c5bc] bg-[#faf9f6] text-[#39444f] hover:bg-[#eceae3]'
                  }`}
                >
                  {opt.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setShowAddForm((open) => !open)}
              className="inline-flex min-h-[30px] shrink-0 items-center gap-1 rounded-lg bg-[#1f4e5f] px-2.5 text-[11px] font-semibold text-white hover:bg-[#173c4a]"
            >
              {showAddForm ? (
                <>
                  <X className="h-3.5 w-3.5" aria-hidden="true" />
                  Close
                </>
              ) : (
                <>
                  <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                  Add slot
                </>
              )}
            </button>
          </div>

          {/* Add new customizable local expansion slot */}
          {showAddForm && (
            <form
              onSubmit={handleCreateSlot}
              className="space-y-2.5 rounded-xl border border-[#1f4e5f]/35 bg-[#faf9f6] p-3"
            >
              <div>
                <p className="text-[11px] font-semibold text-[#1a2026]">Quick-fill local preset</p>
                <div className="mt-1.5 flex flex-wrap gap-1">
                  {AGENCY_PRESETS.map((preset, idx) => (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => handleApplyPreset(idx)}
                      className="rounded-md border border-[#c8c5bc] bg-white px-2 py-1 text-[10px] font-medium text-[#1f4e5f] hover:bg-[#eef4f6]"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              <label className="block">
                <span className="text-[11px] font-medium text-[#525c66]">Slot name</span>
                <input
                  type="text"
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. Trinity Metro TEXRail, Plano Zoning"
                  className="mt-1 min-h-[36px] w-full rounded-lg border border-[#c8c5bc] bg-white px-2.5 text-xs text-[#1a2026] placeholder:text-[#737c85] focus:border-[#1f4e5f] focus:outline-none"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[11px] font-medium text-[#525c66]">Layer type</span>
                  <select
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as SlotCategory)}
                    className="mt-1 min-h-[36px] w-full rounded-lg border border-[#c8c5bc] bg-white px-2 text-xs text-[#1a2026] focus:border-[#1f4e5f] focus:outline-none"
                  >
                    {SLOT_CATEGORIES.map((cat) => (
                      <option key={cat} value={cat}>
                        {SLOT_CATEGORY_META[cat].label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="block">
                  <span className="text-[11px] font-medium text-[#525c66]">Permission status</span>
                  <select
                    value={newStatus}
                    onChange={(e) => setNewStatus(e.target.value as PermissionStatus)}
                    className="mt-1 min-h-[36px] w-full rounded-lg border border-[#c8c5bc] bg-white px-2 text-xs text-[#1a2026] focus:border-[#1f4e5f] focus:outline-none"
                  >
                    {STATUS_OPTIONS.map((st) => (
                      <option key={st} value={st}>
                        {PERMISSION_STATUS_META[st].label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>

              <div className="grid grid-cols-2 gap-2">
                <label className="block">
                  <span className="text-[11px] font-medium text-[#525c66]">Agency / city</span>
                  <input
                    type="text"
                    value={newAgency}
                    onChange={(e) => setNewAgency(e.target.value)}
                    placeholder="e.g. City of Fort Worth"
                    className="mt-1 min-h-[36px] w-full rounded-lg border border-[#c8c5bc] bg-white px-2.5 text-xs text-[#1a2026] placeholder:text-[#737c85] focus:border-[#1f4e5f] focus:outline-none"
                  />
                </label>
                <label className="block">
                  <span className="text-[11px] font-medium text-[#525c66]">City / region</span>
                  <input
                    type="text"
                    value={newRegion}
                    onChange={(e) => setNewRegion(e.target.value)}
                    placeholder="e.g. Tarrant County, TX"
                    className="mt-1 min-h-[36px] w-full rounded-lg border border-[#c8c5bc] bg-white px-2.5 text-xs text-[#1a2026] placeholder:text-[#737c85] focus:border-[#1f4e5f] focus:outline-none"
                  />
                </label>
              </div>

              <label className="block">
                <span className="text-[11px] font-medium text-[#525c66]">
                  Agency portal URL (optional)
                </span>
                <input
                  type="url"
                  value={newPortalUrl}
                  onChange={(e) => setNewPortalUrl(e.target.value)}
                  placeholder="https://..."
                  className="mt-1 min-h-[36px] w-full rounded-lg border border-[#c8c5bc] bg-white px-2.5 text-xs text-[#1a2026] placeholder:text-[#737c85] focus:border-[#1f4e5f] focus:outline-none"
                />
              </label>

              <label className="block">
                <span className="text-[11px] font-medium text-[#525c66]">
                  Contact email (optional)
                </span>
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="gis@agency.gov"
                  className="mt-1 min-h-[36px] w-full rounded-lg border border-[#c8c5bc] bg-white px-2.5 text-xs text-[#1a2026] placeholder:text-[#737c85] focus:border-[#1f4e5f] focus:outline-none"
                />
              </label>

              <button
                type="submit"
                className="inline-flex min-h-[38px] w-full items-center justify-center gap-1.5 rounded-lg bg-[#1f4e5f] px-3 text-xs font-semibold text-white hover:bg-[#173c4a]"
              >
                <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                Save expansion slot
              </button>
            </form>
          )}

          {/* Slots list */}
          {filtered.length === 0 ? (
            <p className="rounded-lg border border-dashed border-[#c8c5bc] bg-[#faf9f6] px-3 py-4 text-center text-[11px] text-[#525c66]">
              No expansion slots match this filter.
            </p>
          ) : (
            <ul className="space-y-2">
              {filtered.map((slot) => {
                const catMeta = SLOT_CATEGORY_META[slot.category];
                const statusMeta = PERMISSION_STATUS_META[slot.status];
                const isOpen = openSlotId === slot.id;
                const mail = buildPermissionEmail({
                  agency: slot.agency,
                  datasetName: slot.name,
                  region: slot.region,
                  dataTypeHint: catMeta.dataTypeHint,
                });

                return (
                  <li
                    key={slot.id}
                    className="rounded-xl border border-[#e4e1d9] bg-[#faf9f6] p-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => setOpenSlotId(isOpen ? null : slot.id)}
                        className="min-w-0 flex-1 text-left"
                      >
                        <div className="flex items-center gap-1.5">
                          <span
                            aria-hidden="true"
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{backgroundColor: catMeta.color}}
                          />
                          <span className="truncate text-xs font-semibold text-[#1a2026]">
                            {slot.name}
                          </span>
                        </div>
                        <p className="mt-0.5 truncate text-[10.5px] text-[#525c66]">
                          {catMeta.shortLabel} · {slot.agency} · {slot.region}
                        </p>
                      </button>

                      <span
                        className={`shrink-0 rounded-md border px-1.5 py-0.5 text-[9.5px] font-semibold whitespace-nowrap ${statusMeta.badgeClass}`}
                      >
                        {statusMeta.label}
                      </span>
                    </div>

                    <div className="mt-2 flex flex-wrap items-center justify-between gap-1.5">
                      <select
                        value={slot.status}
                        aria-label={`Permission status for ${slot.name}`}
                        onChange={(e) => {
                          const nextStatus = e.target.value as PermissionStatus;
                          onUpdateSlot(slot.id, {
                            status: nextStatus,
                            requestedAt:
                              nextStatus === 'waiting_permission' && !slot.requestedAt
                                ? new Date().toISOString().slice(0, 10)
                                : slot.requestedAt,
                          });
                        }}
                        className="min-h-[30px] rounded-md border border-[#c8c5bc] bg-white px-2 text-[10.5px] font-medium text-[#1a2026] focus:border-[#1f4e5f] focus:outline-none"
                      >
                        {STATUS_OPTIONS.map((st) => (
                          <option key={st} value={st}>
                            {PERMISSION_STATUS_META[st].label}
                          </option>
                        ))}
                      </select>

                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => setOpenSlotId(isOpen ? null : slot.id)}
                          className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-[#c8c5bc] bg-white px-2 text-[10.5px] font-semibold text-[#1f4e5f] hover:bg-[#eef4f6]"
                        >
                          <Mail className="h-3 w-3" aria-hidden="true" />
                          {isOpen ? 'Hide walkthrough' : 'Walkthrough'}
                        </button>
                        <button
                          type="button"
                          onClick={() => onDeleteSlot(slot.id)}
                          aria-label={`Delete expansion slot ${slot.name}`}
                          className="inline-flex min-h-[30px] min-w-[30px] items-center justify-center rounded-md text-[#6f2916] hover:bg-[#fdf3f0]"
                        >
                          <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        </button>
                      </div>
                    </div>

                    {isOpen && (
                      <div className="mt-2.5 space-y-2 border-t border-[#e4e1d9] pt-2.5 text-[11px] leading-snug text-[#39444f]">
                        <p>
                          <strong className="text-[#1a2026]">Data format:</strong>{' '}
                          {catMeta.dataTypeHint}
                        </p>

                        <ol className="list-decimal space-y-1 pl-4 text-[#1a2026]">
                          <li>
                            Find the GIS / open-data contact at <strong>{slot.agency}</strong>.
                          </li>
                          <li>
                            Copy the email template below and send it to request written offline
                            caching &amp; display permission.
                          </li>
                          <li>
                            Once approved, save the email date &amp; required attribution note here,
                            and convert approved data to GeoJSON/KML/GPX (&lt; 15k features / 8 MB).
                          </li>
                          <li>
                            Load your authorized file privately via <strong>+ Custom layer</strong>{' '}
                            (does not change locked registry layers).
                          </li>
                        </ol>

                        <div className="rounded-lg border border-[#d4d1c9] bg-white p-2">
                          <div className="flex items-center justify-between gap-2 pb-1">
                            <span className="text-[10px] font-semibold uppercase tracking-wide text-[#525c66]">
                              Permission request email
                            </span>
                            <button
                              type="button"
                              onClick={() => void handleCopyEmail(slot)}
                              className="inline-flex min-h-[26px] items-center gap-1 rounded-md border border-[#1f4e5f]/35 bg-[#eef4f6] px-2 text-[10px] font-semibold text-[#173c4a] hover:bg-[#e1ecef]"
                            >
                              {copiedState?.id === slot.id ? (
                                copiedState.ok ? (
                                  <>
                                    <Check className="h-3 w-3" aria-hidden="true" />
                                    Copied
                                  </>
                                ) : (
                                  'Select & copy'
                                )
                              ) : (
                                <>
                                  <Copy className="h-3 w-3" aria-hidden="true" />
                                  Copy email
                                </>
                              )}
                            </button>
                          </div>
                          <p className="text-[10.5px] font-semibold text-[#1a2026]">
                            {mail.subject}
                          </p>
                          <p className="mt-1 whitespace-pre-line text-[10px] text-[#525c66] max-h-[120px] overflow-y-auto">
                            {mail.body}
                          </p>
                        </div>

                        <label className="block">
                          <span className="text-[10.5px] font-medium text-[#525c66]">
                            Attribution / license notes (saved locally)
                          </span>
                          <input
                            type="text"
                            value={slot.requiredAttribution}
                            onChange={(e) =>
                              onUpdateSlot(slot.id, {requiredAttribution: e.target.value})
                            }
                            placeholder="Paste required attribution text or approval date"
                            className="mt-1 min-h-[34px] w-full rounded-lg border border-[#c8c5bc] bg-white px-2 text-[11px] text-[#1a2026] placeholder:text-[#737c85] focus:border-[#1f4e5f] focus:outline-none"
                          />
                        </label>

                        <div className="flex flex-wrap items-center gap-2 pt-0.5">
                          {(() => {
                            if (!slot.portalUrl) return null;
                            let safeUrl: string | null = null;
                            try {
                              const u = new URL(slot.portalUrl.trim());
                              if (u.protocol === 'https:' || u.protocol === 'http:') {
                                safeUrl = u.toString();
                              }
                            } catch {
                              safeUrl = null;
                            }
                            if (!safeUrl) return null;
                            return (
                              <a
                                href={safeUrl}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1f4e5f] underline decoration-[#1f4e5f]/40 underline-offset-2 hover:text-[#173c4a]"
                              >
                                Agency portal
                                <ExternalLink className="h-3 w-3" aria-hidden="true" />
                              </a>
                            );
                          })()}
                          {slot.contactEmail && (
                            <a
                              href={`mailto:${encodeURIComponent(slot.contactEmail)}?subject=${encodeURIComponent(mail.subject)}&body=${encodeURIComponent(mail.body)}`}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#1f4e5f] underline decoration-[#1f4e5f]/40 underline-offset-2 hover:text-[#173c4a]"
                            >
                              Open in email app
                              <Mail className="h-3 w-3" aria-hidden="true" />
                            </a>
                          )}
                          {onLoadIntoCustomLayer && (
                            <button
                              type="button"
                              onClick={() => onLoadIntoCustomLayer(slot.name, catMeta.color)}
                              className="inline-flex min-h-[30px] items-center gap-1 rounded-md border border-[#1f4e5f]/35 bg-white px-2 text-[10.5px] font-semibold text-[#1f4e5f] hover:bg-[#eef4f6]"
                            >
                              <UploadCloud className="h-3 w-3" aria-hidden="true" />
                              Load into + Custom layer
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}

          <p className="text-[10.5px] leading-snug text-[#525c66]">
            Hard clearance gate note: marking a slot “Permission received” saves your checklist
            locally—it never enables blocked or terms-pending registry layers automatically.
          </p>
        </div>
      )}
    </section>
  );
}
