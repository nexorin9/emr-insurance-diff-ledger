/**
 * Type declarations for inquirer
 */

declare module 'inquirer' {
  export interface ChoiceType {
    name: string;
    value: string;
    short?: string;
    disabled?: boolean | string;
  }

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  export type ValidatorFn = (input: any, answers?: any) => string | boolean;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  export type WhenFn = (answers: any) => boolean;

  export interface Question {
    type?: string;
    name?: string;
    message?: string | ((...args: unknown[]) => string | Promise<string>);
    default?: unknown;
    choices?: ChoiceType[] | ((...args: unknown[]) => ChoiceType[] | Promise<ChoiceType[]>);
    validate?: ValidatorFn;
    when?: WhenFn | boolean;
    filter?: (answer: unknown) => unknown;
    transformer?: (input: unknown, answers?: Record<string, unknown>, flags?: { isFinal?: boolean }) => unknown;
    pageSize?: number;
    prefix?: string;
    suffix?: string;
  }

  export type Questions = Question[];
  export type QuestionCollection = Questions;

  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  export interface Inquirer {
    prompt<T = any>(questions: Questions): Promise<T>;
  }

  const inquirer: Inquirer;
  export default inquirer;
}
