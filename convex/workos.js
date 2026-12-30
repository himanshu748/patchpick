// The Convex Auth and AuthKit issuers share a deployment but never share owners.
export function authKitProviders(clientId){
  if(!clientId||clientId==="disabled")return [];
  if(!/^client_[A-Za-z0-9]+$/.test(clientId))throw Error('Expected a WorkOS public client ID');
  const base={type:'customJwt',algorithm:'RS256',jwks:'https://api.workos.com/sso/jwks/'+clientId};
  return [
    {...base,issuer:'https://api.workos.com/',applicationID:clientId},
    {...base,issuer:'https://api.workos.com/user_management/'+clientId}
  ];
}

export function authKitOwner(identity,clientId){
  if(!identity||!clientId)return null;
  // Signature, expiry and application ID are checked by Convex before this runs.
  if(!authKitProviders(clientId).some(p=>p.issuer===identity.issuer))return null;
  if(!/^user_[a-zA-Z0-9]+$/.test(identity.subject))throw Error('Invalid WorkOS user ID');
  return 'workos:'+clientId+':'+identity.subject;
}
