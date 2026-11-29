import { shopRepository } from '../repositories/shop.repository.js';
import { eventService } from './event.service.js';

export const shopService = {
  categories: () => shopRepository.categories(),
  hosts: () => shopRepository.hosts(),
  locations: () => shopRepository.locations(),
  async events(filters) {
    const [list, mostVisited] = await Promise.all([shopRepository.findEvents(filters), shopRepository.mostVisited(filters)]);
    return { ...list, mostVisited };
  },
  async detail(slug) {
    const event = await eventService.getEventBySlug(slug);
    return { ...event, similar: await shopRepository.similar(event) };
  },
  async variants(slug) {
    const event = await eventService.getEventBySlug(slug);
    const variants = await shopRepository.variants(event.id);
    const now = Date.now();
    return variants.map((ticket) => ({
      ...ticket,
      purchasable: event.status === 'PUBLISHED' && new Date(event.endsAt).getTime() > now &&
        ticket.available > 0 &&
        (!ticket.salesStart || new Date(ticket.salesStart).getTime() <= now) &&
        (!ticket.salesEnd || new Date(ticket.salesEnd).getTime() > now),
    }));
  },
};
