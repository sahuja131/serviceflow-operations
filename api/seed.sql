-- Fictional home services business. Inserted only when this business is new.
INSERT INTO sf_member (business_id, id, name, role) VALUES
    ('linden', 'alex', 'Alex Chen', 'owner'),
    ('linden', 'maya', 'Maya Ellis', 'employee'),
    ('linden', 'noah', 'Noah Bell', 'employee'),
    ('linden', 'sam', 'Sam Patel', 'employee');

INSERT INTO sf_request (business_id, service, customer, notes, status, assignee_id) VALUES
    ('linden', 'Gutter cleaning', 'Ellie Moss', 'Clear both downspouts and check the rear corner.', 'completed', 'maya'),
    ('linden', 'Patio wash', 'Jon Park', 'Move the two chairs before washing.', 'completed', 'noah'),
    ('linden', 'Garden cleanup', 'Lena Brooks', 'Remove fallen leaves from the raised beds.', 'in_progress', 'sam'),
    ('linden', 'Deck refinishing', 'Robin James', 'Sand the steps and apply a clear finish.', 'in_progress', 'maya'),
    ('linden', 'Window cleaning', 'Ari Wells', 'Exterior windows on the ground floor only.', 'assigned', 'noah'),
    ('linden', 'Hedge trimming', 'Owen Rivers', 'Keep the hedge level with the front fence.', 'assigned', 'maya'),
    ('linden', 'Fence repair', 'Nina Cole', 'Replace two loose boards near the side gate.', 'new', NULL),
    ('linden', 'Driveway wash', 'Theo Lane', 'Remove leaf stains near the front steps.', 'new', NULL),
    ('linden', 'Spring yard cleanup', 'Ivy Woods', 'Clear branches and prepare the front beds for planting.', 'new', NULL);
