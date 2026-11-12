-- Diacritic-insensitive product search ("sapun" finds "Săpun", also with the
-- cedilla ş/ţ). Used only in queries; no column or index depends on it.
CREATE EXTENSION IF NOT EXISTS unaccent;
