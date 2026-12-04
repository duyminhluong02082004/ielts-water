"use client";

import { createContext } from "react";

/**
 * ADM-01 — true inside the admin layout. The four admin pages that existed
 * before the shell (tutors, payments, disputes, moderation) still wrap
 * themselves in ProductShell; inside the admin layout that wrapper must not add
 * a second header and footer, so it reads this and renders only its children.
 */
export const AdminEmbedContext = createContext(false);
