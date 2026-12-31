import React, { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { useApp } from '../context/AppContext';
import type { Sport, Tournament, TournamentFormat } from '../types';

interface CreateTournamentModalProps {
  open: boolean;
  onClose: () => void;
  editingTournament?: Tournament | null;
}

const SPORTS: Sport[] = [
  'Cricket',
  'Football',
  'Valorant',
  'BGMI',
  'Badminton',
  'Table Tennis',
];

const DEFAULT_RULES = [
  'All players must carry valid college ID cards.',
  'Teams must report 15 minutes before the scheduled match slot.',
  'Withdrawal grants the opponent an automatic walkover.',
].join('\n');

export const CreateTournamentModal: React.FC<CreateTournamentModalProps> = ({
  open,
  onClose,
  editingTournament = null,
}) => {
  const { createTournament, updateTournament } = useApp();
  const isEditing = Boolean(editingTournament);

  const [name, setName] = useState('');
  const [sport, setSport] = useState<Sport>('Cricket');
  const [format, setFormat] = useState<TournamentFormat>('Knockout');
  const [registrationStartDate, setRegistrationStartDate] = useState('');
  const [registrationEndDate, setRegistrationEndDate] = useState('');
  const [startDate, setStartDate] = useState('2026-12-27');
  const [endDate, setEndDate] = useState('2026-12-30');
  const [matchDurationMinutes, setMatchDurationMinutes] = useState(60);
  const [breakMinutes, setBreakMinutes] = useState(15);
  const [venue, setVenue] = useState('ABES Main Cricket Ground');
  const [maxTeams, setMaxTeams] = useState(8);
  const [description, setDescription] = useState('');
  const [prizeNote, setPrizeNote] = useState(
    'Championship Trophy & Merit Certificates (No Real Money)'
  );
  const [rulesText, setRulesText] = useState(DEFAULT_RULES);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (!open) return;
    setError('');
    if (editingTournament) {
      setName(editingTournament.name);
      setSport(editingTournament.sport);
      setFormat(editingTournament.format);
      setRegistrationStartDate(editingTournament.registrationStartDate ?? '');
      setRegistrationEndDate(editingTournament.registrationEndDate ?? '');
      setStartDate(editingTournament.startDate || '2026-12-27');
      setEndDate(editingTournament.endDate || '2026-12-30');
      setMatchDurationMinutes(editingTournament.matchDurationMinutes ?? 60);
      setBreakMinutes(editingTournament.breakMinutes ?? 15);
      setVenue(editingTournament.venue);
      setMaxTeams(editingTournament.maxTeams);
      setDescription(editingTournament.description);
      setPrizeNote(editingTournament.prizeNote);
      setRulesText(
        editingTournament.rules.length > 0
          ? editingTournament.rules.join('\n')
          : DEFAULT_RULES
      );
    } else {
      setName('');
      setSport('Cricket');
      setFormat('Knockout');
      setRegistrationStartDate('');
      setRegistrationEndDate('');
      setStartDate('2026-12-27');
      setEndDate('2026-12-30');
      setMatchDurationMinutes(60);
      setBreakMinutes(15);
      setVenue('ABES Main Cricket Ground');
      setMaxTeams(8);
      setDescription('');
      setPrizeNote('Championship Trophy & Merit Certificates (No Real Money)');
      setRulesText(DEFAULT_RULES);
    }
  }, [open, editingTournament]);

  if (!open) return null;

  const isEsport = sport === 'Valorant' || sport === 'BGMI';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (name.trim().length < 3) {
      setError('Please enter a tournament name (at least 3 characters).');
      return;
    }
    if (venue.trim().length < 2) {
      setError('Please enter a valid campus venue.');
      return;
    }
    if (endDate < startDate) {
      setError('End date cannot be earlier than start date.');
      return;
    }
    if (registrationStartDate && registrationEndDate && registrationEndDate < registrationStartDate) {
      setError('Registration closing date cannot be earlier than opening date.');
      return;
    }

    const rules = rulesText
      .split('\n')
      .map((line) => line.trim())
      .filter(Boolean);

    setError('');
    setSubmitting(true);

    const payload = {
      name: name.trim(),
      sport,
      format,
      registrationStartDate: registrationStartDate || null,
      registrationEndDate: registrationEndDate || null,
      startDate,
      endDate,
      matchDurationMinutes: Number(matchDurationMinutes) || 60,
      breakMinutes: Math.max(0, Number(breakMinutes) || 0),
      venue: venue.trim(),
      maxTeams: Number(maxTeams) || 8,
      description: description.trim(),
      prizeNote: prizeNote.trim(),
      rules,
    };

    const result = editingTournament
      ? await updateTournament(editingTournament.id, payload)
      : await createTournament({
          ...payload,
          category: isEsport ? 'Esports' : 'Sports',
        });

    setSubmitting(false);

    if (result.ok) {
      onClose();
    } else {
      setError(result.reason || 'Could not save tournament.');
    }
  };

  const inputCls =
    'w-full px-3 py-2 text-sm bg-[#F7F9FC] border border-[#CBD5E1] rounded-md text-[#24313D] focus:outline-none focus:ring-2 focus:ring-[#243B53]/20 focus:border-[#243B53]';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#24313D]/40"
      role="dialog"
      aria-modal="true"
      aria-labelledby="create-tournament-title"
    >
      <div className="bg-white border border-[#E2E8F0] rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto p-6 shadow-lg">
        <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#EDF2F7]">
          <div>
            <h2
              id="create-tournament-title"
              className="text-xl font-semibold text-[#243B53]"
            >
              {isEditing ? 'Edit Tournament' : 'Create Tournament'}
            </h2>
            <p className="text-xs text-[#667085] mt-1">
              {isEditing
                ? `Updating ${editingTournament?.code} · Organiser ownership verified on server.`
                : 'Configure sport, format, registration dates, match schedule slots, and rules.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-[#667085] hover:bg-[#F0F4F8] hover:text-[#24313D] transition-colors"
            aria-label="Close modal"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 mt-5">
          {error && (
            <div className="px-3.5 py-2.5 rounded-md bg-[#FCEEEE] border border-[#EBC8C8] text-xs font-medium text-[#A63232]">
              {error}
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-[#24313D] mb-1.5">
              Tournament Name
            </label>
            <input
              type="text"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g., Spring Semester Cricket Championship"
              className={inputCls}
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#24313D] mb-1.5">
                Sport / Game
              </label>
              <select
                value={sport}
                onChange={(e) => setSport(e.target.value as Sport)}
                className={inputCls}
              >
                {SPORTS.map((s) => (
                  <option key={s} value={s}>
                    {s}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#24313D] mb-1.5">
                Bracket Format
              </label>
              <select
                value={format}
                onChange={(e) => setFormat(e.target.value as TournamentFormat)}
                className={inputCls}
              >
                <option value="Knockout">Single-Elimination Knockout</option>
                <option value="Round-Robin">Round-Robin League</option>
              </select>
            </div>

            <div>
              <label className="block text-xs font-medium text-[#24313D] mb-1.5">
                Max Teams
              </label>
              <input
                type="number"
                min={2}
                max={64}
                value={maxTeams}
                onChange={(e) => setMaxTeams(Math.max(2, Math.min(64, Number(e.target.value) || 2)))}
                className={`${inputCls} tabular-nums`}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#24313D] mb-1.5">
                Registration Opens (optional)
              </label>
              <input
                type="date"
                value={registrationStartDate}
                onChange={(e) => setRegistrationStartDate(e.target.value)}
                className={`${inputCls} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#24313D] mb-1.5">
                Registration Closes (optional)
              </label>
              <input
                type="date"
                value={registrationEndDate}
                onChange={(e) => setRegistrationEndDate(e.target.value)}
                className={`${inputCls} tabular-nums`}
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
            <div>
              <label className="block text-xs font-medium text-[#24313D] mb-1.5">
                Start Date
              </label>
              <input
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
                className={`${inputCls} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#24313D] mb-1.5">
                End Date
              </label>
              <input
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
                className={`${inputCls} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#24313D] mb-1.5">
                Match Duration (min)
              </label>
              <input
                type="number"
                min={15}
                max={480}
                value={matchDurationMinutes}
                onChange={(e) => setMatchDurationMinutes(Number(e.target.value))}
                className={`${inputCls} tabular-nums`}
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-[#24313D] mb-1.5">
                Break Gap (min)
              </label>
              <input
                type="number"
                min={0}
                max={240}
                value={breakMinutes}
                onChange={(e) => setBreakMinutes(Number(e.target.value))}
                className={`${inputCls} tabular-nums`}
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium text-[#24313D] mb-1.5">
              Campus Venue
            </label>
            <input
              type="text"
              value={venue}
              onChange={(e) => setVenue(e.target.value)}
              className={inputCls}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#24313D] mb-1.5">
              Description
            </label>
            <textarea
              rows={2}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Brief overview of eligibility, format, and match scheduling..."
              className={inputCls}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#24313D] mb-1.5">
              Tournament Rules (one rule per line)
            </label>
            <textarea
              rows={3}
              value={rulesText}
              onChange={(e) => setRulesText(e.target.value)}
              className={`${inputCls} text-xs leading-relaxed`}
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-[#24313D] mb-1.5">
              Trophy / Recognition Note
            </label>
            <input
              type="text"
              value={prizeNote}
              onChange={(e) => setPrizeNote(e.target.value)}
              className={inputCls}
            />
          </div>

          <div className="pt-4 border-t border-[#EDF2F7] flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2 text-sm font-medium text-[#486581] border border-[#CBD5E1] rounded-md hover:bg-[#F7F9FC]"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="px-4 py-2 text-sm font-medium bg-[#243B53] text-white rounded-md hover:bg-[#1C2F43] disabled:opacity-60"
            >
              {submitting
                ? 'Saving…'
                : isEditing
                  ? 'Save Changes'
                  : 'Create Tournament'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
