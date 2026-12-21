/** Resolve yoga session video URL from common API shapes. */
export const resolveYogaVideoUri = (item?: any): string | null => {
  if (!item || typeof item !== 'object') return null;

  const candidates = [
    item.video_url,
    item.session_video,
    item.session_video_url,
    item.preview_video,
    item.preview_video_url,
    item.media_url,
    item.video,
    item.file_url,
    item.file,
    item.hls_url,
    item.stream_url,
    item.media?.video_url,
    item.media?.url,
    item.media?.file,
    item.session?.video_url,
    item.session?.media_url,
  ];

  for (const value of candidates) {
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }
  return null;
};

/** Thumbnail / poster image for yoga cards. */
export const resolveYogaThumbnailUri = (item?: any): string => {
  if (!item || typeof item !== 'object') return '';
  const candidates = [
    item.thumbnail_url,
    item.thumbnail,
    item.cover_image,
    item.image_url,
    item.image,
    item.poster_url,
    item.banner_url,
    item.media?.thumbnail_url,
    item.media?.image_url,
  ];
  for (const value of candidates) {
    if (typeof value === 'string' && value.trim()) {
      return value.trim();
    }
  }
  return '';
};

/** Hide a second label when the API repeats the session title as the description. */
export const yogaCardSubtitle = (
  title?: string | null,
  description?: string | null,
): string => {
  const head = String(title || '').trim();
  const body = String(description || '').trim();
  if (!body) return '';
  if (head && body.toLowerCase() === head.toLowerCase()) return '';
  return body;
};

export const mapYogaSessionForList = (item: any) => {
  if (!item || typeof item !== 'object') return null;
  const id = item.id ?? item.session_id;
  if (id == null) return null;

  const video_url = resolveYogaVideoUri(item);
  const thumbnail_url = resolveYogaThumbnailUri(item);

  return {
    ...item,
    id: String(id),
    type: 'yoga',
    title: String(item.title ?? 'Yoga Session'),
    // name: String(item.name ?? item.title ?? 'Yoga Session'),
    short_description:
      item.short_description ||
      '',
    difficulty: item.difficulty || '',
    duration: item.duration_minutes ?? '',
    thumbnail_url,
    video_url: video_url || item.video_url,
  };
};

export const parseTimeToSeconds = (value: any): number => {
  if (value == null || value === '') return 0;
  if (typeof value === 'number' && Number.isFinite(value)) {
    return Math.max(0, value);
  }
  const raw = String(value).trim();
  if (!raw) return 0;
  if (/^\d+(\.\d+)?$/.test(raw)) return Math.max(0, Number(raw));
  const parts = raw.split(':').map(p => Number(p));
  if (parts.some(n => !Number.isFinite(n))) return 0;
  if (parts.length === 3) return parts[0] * 3600 + parts[1] * 60 + parts[2];
  if (parts.length === 2) return parts[0] * 60 + parts[1];
  return 0;
};

/** "45" or 45 minutes becomes the badge "45 min". Text labels stay as written. */
export const formatYogaDurationLabel = (value: unknown): string => {
  const raw = String(value ?? '').trim();
  if (!raw) return '';
  const labeledMinutes = raw.match(
    /^(\d+(?:\.\d+)?)\s*(minutes?|mins?|min)$/i,
  );
  if (labeledMinutes) {
    const rounded = Math.round(Number(labeledMinutes[1]));
    return rounded > 0 ? `${rounded} min` : '';
  }
  if (/[a-z]/i.test(raw)) return raw;
  const minutes = Number(raw);
  if (!Number.isFinite(minutes) || minutes <= 0) return '';
  const rounded = Math.round(minutes);
  return `${rounded} min`;
};

export const formatYogaTime = (seconds: number): string => {
  const total = Math.max(0, Math.floor(Number(seconds) || 0));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) {
    return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  }
  return `${m}:${String(s).padStart(2, '0')}`;
};

export type YogaBreakdownItem = {
  id: string;
  title: string;
  time: string;
  startSeconds: number;
};

const BREAKDOWN_KEY =
  /pose|asana|break|step|segment|chapter|sequence|timeline|section|content|routine/i;

const asObject = (value: any) =>
  value && typeof value === 'object' && !Array.isArray(value) ? value : null;

const toList = (value: any): any[] | null => {
  if (Array.isArray(value)) return value.length ? value : null;
  if (typeof value === 'string') {
    const text = value.trim();
    if (!text.startsWith('[') && !text.startsWith('{')) return null;
    try {
      return toList(JSON.parse(text));
    } catch {
      return null;
    }
  }
  const obj = asObject(value);
  if (!obj) return null;
  const values = Object.values(obj);
  return values.length ? values : null;
};

const toBreakdownItem = (raw: any, index: number): YogaBreakdownItem | null => {
  if (raw == null) return null;
  if (typeof raw === 'string') {
    const title = raw.trim();
    if (!title || title.startsWith('{') || title.startsWith('[')) return null;
    return {
      id: `pose-${index}`,
      title,
      time: '',
      startSeconds: 0,
    };
  }
  const title = String(
    raw.title ??
      raw.name ??
      raw.pose_name ??
      raw.pose ??
      raw.asana ??
      raw.asana_name ??
      raw.label ??
      raw.heading ??
      '',
  ).trim();
  if (!title) return null;
  const startSeconds = parseTimeToSeconds(
    raw.start_seconds ??
      raw.start_time ??
      raw.timestamp ??
      raw.time_seconds ??
      raw.time ??
      raw.offset ??
      0,
  );
  const endSeconds = parseTimeToSeconds(
    raw.end_seconds ?? raw.end_time ?? raw.end ?? 0,
  );
  const durationSeconds = parseTimeToSeconds(
    raw.duration_seconds ??
      raw.length_seconds ??
      raw.hold_seconds ??
      (typeof raw.duration === 'number' || /^\d+(\.\d+)?$/.test(String(raw.duration || ''))
        ? raw.duration
        : 0),
  );
  const durationMinutes = Number(raw.duration_minutes);
  let time = '';
  if (Number.isFinite(durationMinutes) && durationMinutes > 0) {
    time = formatYogaDurationLabel(durationMinutes);
  } else if (startSeconds > 0 && endSeconds > startSeconds) {
    time = `${formatYogaTime(startSeconds)} – ${formatYogaTime(endSeconds)}`;
  } else if (startSeconds > 0) {
    time = formatYogaTime(startSeconds);
  } else if (durationSeconds > 0) {
    time =
      durationSeconds >= 60 && durationSeconds % 60 === 0
        ? formatYogaDurationLabel(durationSeconds / 60)
        : formatYogaTime(durationSeconds);
  } else if (typeof raw.duration === 'string' && /[a-z]/i.test(raw.duration)) {
    time = raw.duration.trim();
  }
  return {
    id: String(raw.id ?? raw.pose_id ?? `pose-${index}`),
    title,
    time,
    startSeconds,
  };
};

const mapBreakdownList = (list: any[] | null): YogaBreakdownItem[] => {
  if (!list?.length) return [];
  return list
    .map((row, index) => toBreakdownItem(row, index))
    .filter(Boolean) as YogaBreakdownItem[];
};

const collectBreakdown = (item: any, seen: Set<any>): YogaBreakdownItem[] => {
  if (!item || typeof item !== 'object' || seen.has(item)) return [];
  seen.add(item);

  const named = [
    item.session_breakdown,
    item.breakdown,
    item.pose_breakdown,
    item.poses,
    item.pose_list,
    item.yoga_poses,
    item.asanas,
    item.steps,
    item.segments,
    item.chapters,
    item.sequence,
    item.timeline,
    item.sections,
    item.contents,
    item.routine,
  ];
  for (const value of named) {
    const mapped = mapBreakdownList(toList(value));
    if (mapped.length) return mapped;
  }

  if (!Array.isArray(item)) {
    for (const [key, value] of Object.entries(item)) {
      if (!BREAKDOWN_KEY.test(key)) continue;
      const mapped = mapBreakdownList(toList(value));
      if (mapped.length) return mapped;
    }
  }

  const nested = [
    item.session,
    item.yoga_session,
    item.detail,
    item.details,
    item.data,
  ];
  for (const child of nested) {
    const mapped = collectBreakdown(child, seen);
    if (mapped.length) return mapped;
  }
  return [];
};

/** Session poses / chapters from whatever list the session payload includes. */
export const getYogaSessionBreakdown = (item?: any): YogaBreakdownItem[] => {
  if (!item || typeof item !== 'object') return [];
  return collectBreakdown(item, new Set());
};

/** Detail endpoints sometimes wrap the session in results or data. */
export const unwrapYogaSession = (response: any) => {
  const root = response?.data ?? response?.result ?? response;
  if (Array.isArray(root)) return root[0] || null;
  if (!root || typeof root !== 'object') return null;
  const list =
    root.results || root.sessions || root.yoga_sessions || root.items || null;
  if (Array.isArray(list) && list.length) return list[0];
  if (root.id || root.session_id || root.title || root.name) return root;
  return null;
};

export const getYogaInstructor = (item?: any) => {
  const src =
    item?.instructor ||
    item?.mentor ||
    item?.teacher ||
    item?.guided_by ||
    item?.coach ||
    null;
  if (!src) return null;
  if (typeof src === 'string') {
    return { name: src, subtitle: '', description: '', imageUri: '' };
  }
  return {
    name: String(src.full_name || src.name || 'Yoga Mentor'),
    subtitle: String(
      src.designation || src.specialization || src.title || '',
    ),
    description: String(src.bio || src.description || ''),
    imageUri: String(src.profile_image || src.image_url || src.image || ''),
  };
};

export const normalizeYogaSessionList = (response: any): any[] => {
  if (!response) return [];
  if (Array.isArray(response)) {
    return response.map(mapYogaSessionForList).filter(Boolean);
  }

  const data = response?.data ?? response?.results ?? response;
  if (Array.isArray(data)) {
    return data.map(mapYogaSessionForList).filter(Boolean);
  }

  if (data && typeof data === 'object') {
    const list =
      data.results ||
      data.sessions ||
      data.yoga_sessions ||
      data.items ||
      null;
    if (Array.isArray(list)) {
      return list.map(mapYogaSessionForList).filter(Boolean);
    }
    if (data.id || data.title || data.name) {
      const mapped = mapYogaSessionForList(data);
      return mapped ? [mapped] : [];
    }
  }

  return [];
};
