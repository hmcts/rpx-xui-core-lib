import { AbstractAppConfig, CurrentUserService, SessionStorageService } from '@hmcts/rpx-xui-core-lib/case/notifier';
import { AbstractFieldReadComponent } from '@hmcts/rpx-xui-core-lib/case/read-fields';

export abstract class PaymentField extends AbstractFieldReadComponent {
    constructor(
        protected readonly appConfig: AbstractAppConfig,
        protected readonly sessionStorage: SessionStorageService
    ) {
        super();
    }

    public getBaseURL() {
        return this.appConfig.getPaymentsUrl();
    }

    public getPayBulkScanBaseURL() {
        return this.appConfig.getPayBulkScanBaseUrl();
    }

    public getRefundsUrl() {
        return this.appConfig.getRefundsUrl();
    }

    public getNotificationUrl() {
        return this.appConfig.getNotificationUrl();
    }

    public getUserRoles() {
        const userDetails = CurrentUserService.readUserInfo(this.sessionStorage);
        if (!userDetails || !userDetails.hasOwnProperty('roles')) {
            return [];
        }
        return userDetails.roles;
    }

    public getUserEmail() {
        const userDetails = CurrentUserService.readUserInfo(this.sessionStorage);
        if (!userDetails || !userDetails.hasOwnProperty('email')) {
            return '';
        }
        return userDetails.email;
    }
}
