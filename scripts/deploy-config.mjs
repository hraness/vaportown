// Pure generation of the ephemeral production configuration. Never edit the dev-safe base.
export function buildDeployWranglerConfig(baseConfig, env, sourceSha) {
  const config = structuredClone(baseConfig);
  config.account_id = env.accountId;

  if (Array.isArray(config.d1_databases) && config.d1_databases.length > 0) {
    const idx = config.d1_databases.findIndex((db) => db.binding === 'DB');
    const targetIdx = idx >= 0 ? idx : 0;
    config.d1_databases[targetIdx] = {
      ...config.d1_databases[targetIdx],
      database_id: env.databaseId,
      database_name: env.databaseName,
      migrations_dir:
        config.d1_databases[targetIdx].migrations_dir ?? '../../packages/db/migrations',
    };
  } else {
    config.d1_databases = [
      {
        binding: 'DB',
        database_name: env.databaseName,
        database_id: env.databaseId,
        migrations_dir: '../../packages/db/migrations',
      },
    ];
  }

  config.r2_buckets = (config.r2_buckets ?? []).filter(binding => binding.binding !== 'USER_BLOBS');
  if (env.r2BucketName === 'vaportown-public-plugin-registry') {
    throw new Error('The public plugin registry cannot be used for private device blobs');
  }
  if (env.r2BucketName) config.r2_buckets.push({ binding: 'USER_BLOBS', bucket_name: env.r2BucketName });

  if (typeof env.emailFrom !== 'string' || !env.emailFrom.trim()) {
    throw new Error('EMAIL_FROM is required for the production email binding');
  }
  // Cloudflare Email Service accepts the adapter's structured send() payload.
  // Restrict sender authority to the same address injected into runtime config:
  // https://developers.cloudflare.com/email-service/configuration/send-bindings/
  config.send_email = [
    ...(Array.isArray(config.send_email) ? config.send_email.filter((binding) => binding.name !== 'SEND_EMAIL') : []),
    { name: 'SEND_EMAIL', allowed_sender_addresses: [env.emailFrom] },
  ];

  config.vars = {
    ...(config.vars ?? {}),
    APP_ORIGIN: env.appOrigin,
    EMAIL_FROM: env.emailFrom,
    AUTH_MODE: 'live',
    COMMIT_SHA: sourceSha,
    ...(env.posthogToken ? { POSTHOG_TOKEN: env.posthogToken } : {}),
    ...(env.stripePriceId ? { STRIPE_PRICE_ID: env.stripePriceId } : {}),
    ...(env.stripePortalConfigId ? { STRIPE_PORTAL_CONFIG_ID: env.stripePortalConfigId } : {}),
    ...(env.apnsKeyId ? { APNS_KEY_ID: env.apnsKeyId } : {}),
    ...(env.apnsTeamId ? { APNS_TEAM_ID: env.apnsTeamId } : {}),
    ...(env.apnsBundleId ? { APNS_BUNDLE_ID: env.apnsBundleId } : {}),
    ...(env.accountId ? { CF_ACCOUNT_ID: env.accountId } : {}),
  };

  if (!config.durable_objects) {
    config.durable_objects = {
      bindings: [{ name: 'USER_POOL_DO', class_name: 'UserPoolDO' }],
    };
  }
  if (!config.migrations) {
    config.migrations = [{ tag: 'v1', new_sqlite_classes: ['UserPoolDO'] }];
  }

  if (env.customDomain) {
    config.routes = [
      { pattern: env.customDomain, custom_domain: true },
      { pattern: `www.${env.customDomain}`, custom_domain: true },
    ];
  }

  return config;
}
