import { TIME } from '../balance/time';

export type Plan = 'stay' | 'leave';
const DAY = 24 * 60;
const at = (day: number, hour: number, minute = 0) => (day - 1) * DAY + hour * 60 + minute;

export type MessageId =
  | 'missed' | 'alert' | 'awake' | 'choose' | 'stayReply' | 'leaveReply' | 'stayEvening' | 'leaveEvening'
  | 'trains' | 'dad' | 'lastDay' | 'goodbye';
export type Sender = 'nadia' | 'city' | 'calls';

interface Message { id: MessageId; from: Sender; /** Clock minutes of the run. */ at: number; plan?: Plan; /** Minutes after the answer, or after the call, instead of a fixed time. */ afterPlan?: number; afterCall?: number; }

/** Everything the phone receives. The first four came while the player slept. */
export const MESSAGES: readonly Message[] = [
  { id: 'missed', from: 'calls', at: at(1, 2, 41) },
  { id: 'alert', from: 'city', at: at(1, 5, 30) },
  { id: 'awake', from: 'nadia', at: at(1, 6, 12) },
  { id: 'choose', from: 'nadia', at: at(1, 6, 48) },
  { id: 'stayReply', from: 'nadia', at: 0, plan: 'stay', afterPlan: 4 },
  { id: 'leaveReply', from: 'nadia', at: 0, plan: 'leave', afterCall: 3 },
  { id: 'stayEvening', from: 'nadia', at: at(1, 20, 30), plan: 'stay' },
  { id: 'leaveEvening', from: 'nadia', at: at(1, 20, 30), plan: 'leave' },
  { id: 'trains', from: 'city', at: at(2, 9) },
  { id: 'dad', from: 'nadia', at: at(3, 8, 20) },
  { id: 'lastDay', from: 'city', at: at(5, 12) },
  { id: 'goodbye', from: 'nadia', at: at(5, 17, 5) },
];
/** The phone network stops for good. */
export const NETWORK_ENDS = at(6, 0);
export const WAKING = TIME.startMinute;
