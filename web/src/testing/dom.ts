import type { ComponentFixture } from '@angular/core/testing';

/**
 * Waits for async handlers (e.g. a form's submit action) to finish.
 * fixture.whenStable() alone does not track their promise chains.
 */
export async function settle(fixture: ComponentFixture<unknown>): Promise<void> {
  await new Promise((resolve) => setTimeout(resolve));
  await fixture.whenStable();
}

export function query<T extends Element = HTMLElement>(fixture: ComponentFixture<unknown>, selector: string): T | null {
  return (fixture.nativeElement as HTMLElement).querySelector<T>(selector);
}

export function queryAll<T extends Element = HTMLElement>(fixture: ComponentFixture<unknown>, selector: string): T[] {
  return [...(fixture.nativeElement as HTMLElement).querySelectorAll<T>(selector)];
}

export function text(fixture: ComponentFixture<unknown>, selector: string): string {
  return query(fixture, selector)?.textContent?.trim() ?? '';
}

/** Sets an input's value like a user would, then leaves the field (marks it touched). */
export async function typeInto(fixture: ComponentFixture<unknown>, selector: string, value: string): Promise<void> {
  const input = query<HTMLInputElement>(fixture, selector);
  if (!input) throw new Error(`No input matches ${selector}`);
  input.value = value;
  input.dispatchEvent(new Event('input'));
  input.dispatchEvent(new Event('blur'));
  await fixture.whenStable();
}

export async function submitForm(fixture: ComponentFixture<unknown>): Promise<void> {
  query(fixture, 'form')!.dispatchEvent(new Event('submit', { cancelable: true }));
  await fixture.whenStable();
}

export async function click(fixture: ComponentFixture<unknown>, selector: string): Promise<void> {
  const element = query<HTMLElement>(fixture, selector);
  if (!element) throw new Error(`Nothing matches ${selector}`);
  element.click();
  await fixture.whenStable();
}
