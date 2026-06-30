-- ============================================================================
-- Seed data: protocol document metadata for the 13 supported emergencies.
-- The actual text + vectors are produced by ai-service/scripts/build_index.py.
-- This table just tracks what is expected to be indexed.
-- ============================================================================

INSERT INTO protocol_documents (title, source, emergency_type, language, version)
VALUES
  ('Choking - Adult/Child First Aid',        'Starter (WHO/Red Cross aligned)', 'choking',           'en', '1.0'),
  ('CPR / Unconscious Person',               'Starter (WHO/Red Cross aligned)', 'cpr',               'en', '1.0'),
  ('Severe Bleeding Control',                'Starter (WHO/Red Cross aligned)', 'bleeding',          'en', '1.0'),
  ('Burns First Aid',                        'Starter (WHO/Red Cross aligned)', 'burns',             'en', '1.0'),
  ('Fractures and Sprains',                  'Starter (WHO/Red Cross aligned)', 'fracture',          'en', '1.0'),
  ('Stroke Recognition (FAST)',              'Starter (WHO/Red Cross aligned)', 'stroke',            'en', '1.0'),
  ('Heart Attack First Aid',                 'Starter (WHO/Red Cross aligned)', 'heart_attack',      'en', '1.0'),
  ('Seizures First Aid',                     'Starter (WHO/Red Cross aligned)', 'seizure',           'en', '1.0'),
  ('Severe Allergic Reaction (Anaphylaxis)', 'Starter (WHO/Red Cross aligned)', 'allergic_reaction', 'en', '1.0'),
  ('Poisoning First Aid',                    'Starter (WHO/Red Cross aligned)', 'poisoning',         'en', '1.0'),
  ('Drowning Rescue and Care',              'Starter (WHO/Red Cross aligned)', 'drowning',          'en', '1.0'),
  ('Snake Bite First Aid',                   'Starter (WHO/Red Cross aligned)', 'snake_bite',        'en', '1.0'),
  ('Heat Stroke First Aid',                  'Starter (WHO/Red Cross aligned)', 'heat_stroke',       'en', '1.0')
ON CONFLICT DO NOTHING;
