import { getPool } from '../config/db.js';
import { eventRepository, buildEventListQuery } from './event.repository.js';
import { mapTicketType } from '../models/ticket-type.model.js';

// La misma visibilidad que Events; las facetas no exponen contactos privados.
const visible = "e.is_active = TRUE AND e.deleted_at IS NULL AND e.status IN ('PUBLISHED','SOLD_OUT')";
export const shopRepository = {
  findEvents: (filters) => eventRepository.findAll(filters),
  async mostVisited(filters) {
    const { popularSql, filterValues } = buildEventListQuery(filters);
    try {
      return (await getPool().query(popularSql, filterValues)).rows;
    } catch (error) {
      // El catálogo también se sirve antes de aplicar la migración 015.
      if (error.code === '42P01' && error.message.includes('"event_daily_views"')) return null;
      throw error;
    }
  },
  async similar(event) {
    const result = await getPool().query(`SELECT e.slug, e.title, e.poster_url AS "posterUrl", v.municipality,
      similarity.score AS "sharedFilters", e.ends_at <= NOW() AS "hasEnded"
      FROM events e JOIN venues v ON v.id = e.venue_id
      CROSS JOIN LATERAL (SELECT
        (e.music_genres && $2)::int + (e.event_type = $3)::int +
        (e.atmosphere && $4)::int + (v.municipality = $5)::int AS score) similarity
      WHERE ${visible} AND e.id <> $1 AND (e.ends_at > NOW() OR $6::timestamptz <= NOW()) AND similarity.score >= 2
      ORDER BY similarity.score DESC, (e.ends_at > NOW()) DESC,
        abs(extract(epoch FROM e.starts_at - $7::timestamptz)), e.id LIMIT 6`,
      [event.id, event.musicGenres, event.eventType, event.atmosphere, event.municipality, event.endsAt, event.startsAt]);
    return result.rows;
  },
  async categories() {
    const { rows } = await getPool().query(`SELECT DISTINCT unnest(e.music_genres) AS id
      FROM events e WHERE ${visible} ORDER BY id`);
    return rows.map(({ id }) => ({ id, name: id.replaceAll('_', ' ') }));
  },
  async hosts() {
    const { rows } = await getPool().query(`SELECT p.id,p.slug,p.name,p.description
      FROM promoters p WHERE EXISTS (SELECT 1 FROM events e
      WHERE e.promoter_id=p.id AND ${visible}) ORDER BY p.name,p.id`);
    return rows;
  },
  async locations() {
    const { rows } = await getPool().query(`SELECT v.id,v.slug,v.name,v.municipality,v.province,
      v.image_url AS "imageUrl" FROM venues v WHERE EXISTS (SELECT 1 FROM events e
      WHERE e.venue_id=v.id AND ${visible}) ORDER BY v.name,v.id`);
    return rows;
  },
  async variants(eventId) {
    const { rows } = await getPool().query(`SELECT *, greatest(0, quantity-sold-reserved) AS available
      FROM ticket_types WHERE event_id=$1 AND active=TRUE ORDER BY price,id`, [eventId]);
    return rows.map(mapTicketType);
  },
};
