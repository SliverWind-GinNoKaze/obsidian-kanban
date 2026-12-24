import type * as MomentNS from 'moment';
import { moment as obsidianMoment } from 'obsidian';

const raw = obsidianMoment as unknown as (...args: unknown[]) => MomentNS.Moment;

// 显式声明 moment 的类型，避免依赖运行期插件的全局类型推断。
// Declare moment's type explicitly instead of relying on ambient runtime types.
export type Moment = MomentNS.Moment;
export type MomentStartOf = MomentNS.unitOfTime.StartOf;
type MomentInput = MomentNS.MomentInput;
type MomentFormatSpecification = MomentNS.MomentFormatSpecification;

export interface MomentFactory {
  (): Moment;
  (inp: MomentInput, strict?: boolean): Moment;
  (inp: MomentInput, format: MomentFormatSpecification, strict?: boolean): Moment;
  (inp: MomentInput, format: MomentFormatSpecification, language?: string, strict?: boolean): Moment;
  isMoment(obj: unknown): obj is Moment;
  locale(language?: string): string;
}

const factory = ((...args: unknown[]) => raw(...args)) as MomentFactory;
factory.isMoment = (obj: unknown): obj is Moment =>
  (obsidianMoment as unknown as { isMoment: (value: unknown) => boolean }).isMoment(obj);
factory.locale = (language?: string): string =>
  (obsidianMoment as unknown as { locale: (lang?: string) => string }).locale(language);

export const moment = factory;
