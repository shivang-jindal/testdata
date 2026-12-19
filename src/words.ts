/**
 * Fixed word lists. Everything the generators emit is picked from these,
 * so output never depends on the network, the clock or the locale data.
 */

export const FIRST_NAMES = [
  'Ada', 'Amir', 'Ana', 'Aria', 'Ben', 'Carlos', 'Chloe', 'Daniel', 'Diego',
  'Elena', 'Emma', 'Ethan', 'Fatima', 'Felix', 'Grace', 'Hana', 'Hugo',
  'Ines', 'Ivan', 'Jade', 'Jonas', 'Julia', 'Kai', 'Leo', 'Liam', 'Lina',
  'Lucas', 'Maria', 'Maya', 'Mia', 'Nadia', 'Noah', 'Nora', 'Omar', 'Owen',
  'Priya', 'Ravi', 'Rosa', 'Sam', 'Sara', 'Sofia', 'Theo', 'Uma', 'Victor',
  'Wei', 'Yara', 'Zoe',
] as const;

export const LAST_NAMES = [
  'Anderson', 'Baker', 'Becker', 'Bianchi', 'Chen', 'Costa', 'Diaz',
  'Dubois', 'Evans', 'Fischer', 'Garcia', 'Gupta', 'Hansen', 'Hoffman',
  'Ito', 'Jain', 'Johnson', 'Kapoor', 'Keller', 'Kim', 'Kumar', 'Lopez',
  'Martin', 'Mehta', 'Miller', 'Moreau', 'Nakamura', 'Nguyen', 'Novak',
  'Patel', 'Rossi', 'Roy', 'Santos', 'Schmidt', 'Sharma', 'Silva', 'Singh',
  'Smith', 'Tanaka', 'Taylor', 'Verma', 'Wang', 'Weber', 'Wilson', 'Yang',
  'Zhang',
] as const;

export const CITIES = [
  'Amsterdam', 'Austin', 'Barcelona', 'Bengaluru', 'Berlin', 'Boston',
  'Cairo', 'Cape Town', 'Chicago', 'Copenhagen', 'Delhi', 'Dubai', 'Dublin',
  'Edinburgh', 'Frankfurt', 'Geneva', 'Helsinki', 'Istanbul', 'Jakarta',
  'Kyoto', 'Lagos', 'Lisbon', 'London', 'Los Angeles', 'Madrid', 'Melbourne',
  'Mexico City', 'Milan', 'Montreal', 'Mumbai', 'Munich', 'Nairobi',
  'New York', 'Oslo', 'Paris', 'Prague', 'Rio de Janeiro', 'San Francisco',
  'Santiago', 'Sao Paulo', 'Seoul', 'Shanghai', 'Singapore', 'Stockholm',
  'Sydney', 'Tokyo', 'Toronto', 'Vancouver', 'Vienna', 'Warsaw', 'Zurich',
] as const;

export const COUNTRIES = [
  'Argentina', 'Australia', 'Austria', 'Belgium', 'Brazil', 'Canada',
  'Chile', 'China', 'Colombia', 'Czechia', 'Denmark', 'Egypt', 'Finland',
  'France', 'Germany', 'Greece', 'India', 'Indonesia', 'Ireland', 'Israel',
  'Italy', 'Japan', 'Kenya', 'Malaysia', 'Mexico', 'Netherlands',
  'New Zealand', 'Nigeria', 'Norway', 'Poland', 'Portugal', 'Romania',
  'Saudi Arabia', 'Singapore', 'South Africa', 'South Korea', 'Spain',
  'Sweden', 'Switzerland', 'Thailand', 'Turkey', 'Ukraine',
  'United Arab Emirates', 'United Kingdom', 'United States', 'Vietnam',
] as const;

export const COMPANY_SUFFIXES = [
  'Inc', 'LLC', 'Group', 'Labs', 'Systems', 'Holdings', 'Partners',
  '& Sons', 'Technologies', 'Industries',
] as const;

export const EMAIL_DOMAINS = [
  'example.com', 'mail.test', 'inbox.dev', 'post.io', 'acme.org',
] as const;

export const DOMAIN_WORDS = [
  'acme', 'bluebird', 'northwind', 'orbit', 'pixel', 'quasar', 'rivet',
  'solstice', 'tidewater', 'vertex', 'willow', 'zephyr',
] as const;

export const TLDS = ['com', 'io', 'dev', 'org', 'net', 'co'] as const;

export const LOREM_WORDS = [
  'lorem', 'ipsum', 'dolor', 'sit', 'amet', 'consectetur', 'adipiscing',
  'elit', 'sed', 'do', 'eiusmod', 'tempor', 'incididunt', 'ut', 'labore',
  'et', 'dolore', 'magna', 'aliqua', 'enim', 'ad', 'minim', 'veniam', 'quis',
  'nostrud', 'exercitation', 'ullamco', 'laboris', 'nisi', 'aliquip', 'ex',
  'ea', 'commodo', 'consequat', 'duis', 'aute', 'irure', 'in',
  'reprehenderit', 'voluptate', 'velit', 'esse', 'cillum', 'eu', 'fugiat',
  'nulla', 'pariatur', 'excepteur', 'sint', 'occaecat', 'cupidatat', 'non',
  'proident', 'sunt', 'culpa', 'qui', 'officia', 'deserunt', 'mollit',
  'anim', 'id', 'est', 'laborum',
] as const;
