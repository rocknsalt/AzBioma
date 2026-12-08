// Fictional people. Combinations are generated, none correspond to real individuals.

export const FIRST_NAMES = [
  'Aiden', 'Alicja', 'Amara', 'Anders', 'Anya', 'Arjun', 'Beatrix', 'Bruno', 'Callum', 'Camille', 'Carlos', 'Chiara',
  'Dario', 'Dmitri', 'Elena', 'Elif', 'Emil', 'Farah', 'Felix', 'Freya', 'Gabriel', 'Greta', 'Hana', 'Henrik', 'Ingrid',
  'Isla', 'Ivan', 'Jakub', 'Jonas', 'Julia', 'Kai', 'Karolina', 'Lars', 'Laila', 'Leon', 'Lucia', 'Magnus', 'Maja',
  'Marco', 'Mateusz', 'Mei', 'Mila', 'Nadia', 'Nils', 'Noor', 'Olga', 'Oscar', 'Paula', 'Pavel', 'Petra', 'Rafael',
  'Rania', 'Rhys', 'Sana', 'Sebastian', 'Selin', 'Sofia', 'Stefan', 'Tariq', 'Thea', 'Tomasz', 'Uma', 'Viktor', 'Wanda',
  'Yara', 'Yusuf', 'Zofia', 'Zoran',
];

export const LAST_NAMES = [
  'Albrecht', 'Andersson', 'Bergstrom', 'Bianchi', 'Brandt', 'Castillo', 'Chaudhry', 'Cieslak', 'Dahl', 'Demir', 'Dubois',
  'Eriksen', 'Fischer', 'Fontaine', 'Gallagher', 'Grabowski', 'Haas', 'Hoffmann', 'Ibrahim', 'Jankowski', 'Jensen',
  'Kaminski', 'Keller', 'Kowalczyk', 'Kruger', 'Lindqvist', 'Lopez', 'Madsen', 'Marek', 'Moreau', 'Nakamura', 'Novak',
  'Nowicki', 'Okafor', 'Olsen', 'Pereira', 'Petrov', 'Quinn', 'Ricci', 'Rosen', 'Sandberg', 'Santos', 'Schaefer',
  'Silva', 'Sokolov', 'Stein', 'Svensson', 'Tanaka', 'Thorsen', 'Vasquez', 'Vogel', 'Walker', 'Wojcik', 'Yilmaz', 'Zielinski',
];

export const DEPARTMENTS: ReadonlyArray<{ name: string; titles: string[]; weight: number; frontline?: boolean }> = [
  { name: 'Engineering',     weight: 22, titles: ['Software Engineer', 'Senior Software Engineer', 'DevOps Engineer', 'Cloud Engineer', 'QA Engineer', 'Engineering Manager'] },
  { name: 'IT Operations',   weight: 9,  titles: ['Systems Administrator', 'Cloud Architect', 'Service Desk Analyst', 'Network Engineer', 'IT Manager'] },
  { name: 'Finance',         weight: 8,  titles: ['Financial Analyst', 'Accountant', 'Controller', 'Procurement Specialist'] },
  { name: 'Sales',           weight: 14, titles: ['Account Executive', 'Sales Manager', 'Business Development Rep', 'Solutions Consultant'] },
  { name: 'Marketing',       weight: 7,  titles: ['Marketing Specialist', 'Content Manager', 'Digital Marketing Lead'] },
  { name: 'Customer Support', weight: 10, titles: ['Support Agent', 'Support Team Lead', 'Customer Success Manager'] },
  { name: 'Human Resources', weight: 4,  titles: ['HR Business Partner', 'Recruiter', 'People Operations Lead'] },
  { name: 'Operations',      weight: 8,  titles: ['Operations Coordinator', 'Logistics Planner', 'Supply Chain Analyst'] },
  { name: 'Legal',           weight: 2,  titles: ['Legal Counsel', 'Compliance Officer'] },
  { name: 'Warehouse',       weight: 8,  titles: ['Warehouse Operator', 'Shift Supervisor', 'Forklift Operator'], frontline: true },
  { name: 'Retail Stores',   weight: 8,  titles: ['Store Associate', 'Store Manager', 'Visual Merchandiser'], frontline: true },
];

export const CITIES = ['Amsterdam', 'Warsaw', 'Berlin', 'Gdansk', 'Rotterdam', 'Prague'];
