import { DateFormatter, FormatTranslatorService } from '@hmcts/rpx-xui-core-lib/case/notifier';

export const createDateFormatter = () => new DateFormatter(new FormatTranslatorService());

export const expectedLocalHour = (hour: number): number => {
  let expectedHour = hour - new Date(2017, 6, 26).getTimezoneOffset() / 60;
  if (expectedHour > 12) {
    expectedHour -= 12;
  } else if (expectedHour === 0) {
    expectedHour = 12;
  }
  return expectedHour;
};
