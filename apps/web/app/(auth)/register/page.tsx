'use client';

import { use } from 'react';

import { register } from '../../../src/auth/auth-api';
import { RegisterForm } from '../../../src/components/auth-form';
import { useI18n } from '../../../src/i18n/i18n-provider';
import { ConversionPageSignal } from '../../../src/marketing/components/conversion-signal';

type RegistrationQuery = { plan?: string | string[] };

export default function RegisterPage({ searchParams }: { searchParams: Promise<RegistrationQuery> }) {
  const { plan } = use(searchParams);
  const { locale } = useI18n();
  return <><ConversionPageSignal event="registration_arrival" locale={locale} /><RegisterForm submit={register} planId={typeof plan === 'string' ? plan : undefined} /></>;
}
