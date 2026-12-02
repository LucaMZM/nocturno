import { createHmac, randomBytes } from 'node:crypto';
import { eventViewsRepository } from '../repositories/event-views.repository.js';
import { AppError } from '../utils/AppError.js';

// El límite por cliente protege el contador agregado frente a ráfagas.
const secret = randomBytes(32), rates = new Map();
let day = '';
export const eventViewsService = {
  async record(slug, { ip, agent, purpose }) {
    if (!agent || /bot|crawler|spider|headless/i.test(agent) || /prefetch|prerender/i.test(purpose ?? '')) return false;
    const today = new Intl.DateTimeFormat('sv-SE', { timeZone: 'Europe/Madrid' }).format(new Date());
    if (today !== day) { rates.clear(); day = today; }
    const client = createHmac('sha256', secret).update(today + ip).digest('hex');
    const now = Date.now(), rate = rates.get(client);
    if ((rate && rate.until > now && rate.count >= 30) || (!rate && rates.size >= 100000))
      throw new AppError(429, 'VIEW_RATE_LIMIT', 'Demasiadas solicitudes');
    rates.set(client, { until: rate?.until > now ? rate.until : now + 60000,
      count: rate?.until > now ? rate.count + 1 : 1 });
    return eventViewsRepository.record(slug);
  },
  ranking(actor, days) {
    if (actor.role !== 'ADMIN' && !actor.promoterId) throw new AppError(403, 'FORBIDDEN', 'Sin promotor asociado');
    return eventViewsRepository.ranking(actor, days);
  },
};
