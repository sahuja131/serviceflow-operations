-- Demo bootstrap for a dedicated PostgreSQL database. No destructive migrations.
CREATE TABLE IF NOT EXISTS sf_business (
    id text PRIMARY KEY,
    name text NOT NULL
);

CREATE TABLE IF NOT EXISTS sf_member (
    business_id text REFERENCES sf_business(id),
    id text NOT NULL,
    name text NOT NULL,
    role text NOT NULL CHECK (role IN ('owner','employee')),
    PRIMARY KEY (business_id, id)
);

CREATE TABLE IF NOT EXISTS sf_request (
    id integer GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
    business_id text NOT NULL REFERENCES sf_business(id),
    customer varchar(80) NOT NULL CHECK (length(trim(customer)) > 0),
    service varchar(100) NOT NULL CHECK (length(trim(service)) > 0),
    notes varchar(500) NOT NULL DEFAULT '',
    status text NOT NULL DEFAULT 'new'
        CHECK (status IN ('new', 'assigned', 'in_progress', 'completed')),
    assignee_id text,
    version integer NOT NULL DEFAULT 1 CHECK (version > 0),
    FOREIGN KEY (business_id, assignee_id) REFERENCES sf_member (business_id, id),
    CHECK ((status = 'new') = (assignee_id IS NULL))
);

CREATE INDEX IF NOT EXISTS sf_request_team ON sf_request(business_id, assignee_id);
