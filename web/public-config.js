// Cloud connection for this site.
// The browser talks only to this site's own /_c gateway (see api/c.js). The real address and access key stay on the server, so nothing
// here identifies where the data lives. userDomain: scorer usernames become username@userDomain  (e.g. vikash -> vikash@phccl.example)
window.PHCCL_PUBLIC_CLOUD={
 url: '/_c',
 key: 'proxy',
 userDomain: 'phccl.example'  // must match the admin email seeded by the SQL (vikash@phccl.example)
};
