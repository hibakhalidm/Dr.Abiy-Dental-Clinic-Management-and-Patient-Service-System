"use client";

import type { ReactNode } from "react";
import { translateText, useLanguage } from "@/components/LanguageProvider";

export function ServiceName({ name, nameAmharic }: { name: string; nameAmharic?: string | null }) {
  const { language } = useLanguage();
  return <>{language === "am" && nameAmharic ? nameAmharic : translateText(name, language)}</>;
}

export function ServiceDescription({ description, descriptionAmharic }: { description: string; descriptionAmharic?: string | null }) {
  const { language } = useLanguage();
  return <>{language === "am" && descriptionAmharic ? descriptionAmharic : translateText(description, language)}</>;
}

export function LocalizedService({ name, nameAmharic, description, descriptionAmharic, children }: { name: string; nameAmharic?: string | null; description: string; descriptionAmharic?: string | null; children?: ReactNode }) {
  return <><ServiceName name={name} nameAmharic={nameAmharic} /><ServiceDescription description={description} descriptionAmharic={descriptionAmharic} />{children}</>;
}
