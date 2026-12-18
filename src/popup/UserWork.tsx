import { uiMessage } from "../utils/uiLocale";
import ContributionEntry from "./ContributionEntry";
import { LoadingOutlined } from "@ant-design/icons";
import { Spin } from "antd";
import { MessageInstance } from "antd/es/message/interface";
import * as React from "react";
import Config from "../config";
import { getUserInfo, setUsername } from "../requests/user";
import { getErrorMessage, getFormattedHours } from "../utils/formating";
import { getHash } from "../utils/hash";
import { isCommunityTokenKey } from "../utils/communityIdentity";
import { StorageChangesObject } from "../config/config";
import { isFirefox } from "../utils/";
import { hasFirefoxDataPermission, requestFirefoxDataPermission } from "../utils/firefoxDataPermissions";

interface UserWorkProps {
    messageApi: MessageInstance;

    copyToClipboard: (text: string) => void;
}

interface UserWorkState {
    userName: string;
    viewCount: number;
    minutesSaved: number;
    segmentCount: number | null;

    editingUsername: boolean;
    usernameLoading: boolean;
    contributionCalendarNewDismissed: boolean;
    firefoxNeedsConsent: boolean;
    firefoxConsentBusy: boolean;
}

class UserWork extends React.Component<UserWorkProps, UserWorkState> {
    userNameInputRef: React.RefObject<HTMLInputElement>;
    private request = 0;
    private identityChanged = (changes: StorageChangesObject) => {
        if (Object.keys(changes).some(key => isCommunityTokenKey(key) && changes[key].oldValue !== undefined) ||
            changes.userID || changes.serverPreferences || changes.testingServer || changes.officialServers) {
            this.loadUserInfo();
        } else if (changes.skipCount || changes.minutesSaved) {
            this.forceUpdate();
        }
    };
    private permissionListener = () => {
        void this.syncFirefoxConsent();
    };

    constructor(props: UserWorkProps) {
        super(props);
        this.state = {
            userName: "",
            viewCount: null,
            minutesSaved: 0,
            segmentCount: null,
            editingUsername: false,
            usernameLoading: true,
            contributionCalendarNewDismissed: Config.local.contributionCalendarNewDismissed,
            firefoxNeedsConsent: false,
            firefoxConsentBusy: false,
        };

        this.userNameInputRef = React.createRef<HTMLInputElement>();
    }

    componentDidMount(): void {
        Config.configLocalListeners.push(this.identityChanged);
        Config.configSyncListeners.push(this.identityChanged);
        this.loadUserInfo();
        if (isFirefox()) {
            void this.syncFirefoxConsent();
            chrome.permissions?.onAdded?.addListener(this.permissionListener);
            chrome.permissions?.onRemoved?.addListener(this.permissionListener);
        }
    }

    componentWillUnmount(): void {
        this.request++;
        for (const listeners of [Config.configLocalListeners, Config.configSyncListeners]) {
            const index = listeners.indexOf(this.identityChanged);
            if (index >= 0) listeners.splice(index, 1);
        }
        if (isFirefox()) {
            chrome.permissions?.onAdded?.removeListener(this.permissionListener);
            chrome.permissions?.onRemoved?.removeListener(this.permissionListener);
        }
    }

    async syncFirefoxConsent(): Promise<void> {
        const granted = await hasFirefoxDataPermission("authenticationInfo");
        this.setState({ firefoxNeedsConsent: !granted });
    }

    enableFirefoxContributions = async (): Promise<void> => {
        this.setState({ firefoxConsentBusy: true });
        try {
            const granted = await requestFirefoxDataPermission("authenticationInfo");
            this.setState({ firefoxNeedsConsent: !granted });
            if (granted) {
                this.setState({ usernameLoading: true });
                this.loadUserInfo();
            } else {
                this.props.messageApi.error(uiMessage("firefoxContributionPermissionRequired"));
            }
        } finally {
            this.setState({ firefoxConsentBusy: false });
        }
    };

    loadUserInfo(): void {
        const request = ++this.request;
        this.setState({ usernameLoading: true, userName: "", editingUsername: false, viewCount: null, segmentCount: null });
        getHash(Config.config.userID)
            .then((hash) => getUserInfo(hash))
            .then((res) => {
                if (request === this.request && res.status === 200) {
                    const userInfo = JSON.parse(res.responseText);
                    if (!Number.isSafeInteger(userInfo.segmentCount) || userInfo.segmentCount < 0) return;
                    this.setState({
                        userName: userInfo.userName,
                        viewCount: userInfo.viewCount,
                        minutesSaved: userInfo.minutesSaved,
                        segmentCount: userInfo.segmentCount,
                    });

                    Config.config.isVip = userInfo.vip;
                    Config.config.permissions = userInfo.permissions;
                }
            })
            .catch(() => { /* Show retry instead of a stale or invented zero. */ })
            .finally(() => {
                if (request === this.request) this.setState({ usernameLoading: false });
            });
    }

    //make the options username setting option visible
    editUsername() {
        this.setState({ editingUsername: true });
    }

    //submit the new username
    submitUsername() {
        const inputUserName = this.userNameInputRef.current.value;
        if (!inputUserName || inputUserName.length == 0) {
            return;
        }
        if (inputUserName === this.state.userName) {
            this.setState({ editingUsername: false });
            return;
        }

        this.setState({ usernameLoading: true });

        setUsername(inputUserName)
            .then((response) => {
                if (response.status == 200) {
                    this.setState({ editingUsername: false, userName: inputUserName });
                } else {
                    this.props.messageApi.error(getErrorMessage(response.status, response.responseText));
                }
            })
            .finally(() => {
                this.setState({ usernameLoading: false });
            });
    }

    render(): React.ReactNode {
        return (
            <div className={"sbYourWorkBox"}>
                <h1 className="sbHeader" style={{ padding: "8px 15px" }}>
                    {uiMessage("yourWork")}
                </h1>
                <div className="sbYourWorkCols">
                    {/* <!-- Username --> */}
                    <div id="usernameElement">
                        <p className="u-mZ grey-text">{uiMessage("Username")}</p>
                        <Spin spinning={this.state.usernameLoading} delay={50} indicator={<LoadingOutlined spin />}>
                            {this.state.editingUsername ? (
                                <div id="setUsername">
                                    <input
                                        ref={this.userNameInputRef}
                                        id="usernameInput"
                                        placeholder="Username"
                                        defaultValue={this.state.userName}
                                    />
                                    <button id="submitUsername" onClick={this.submitUsername.bind(this)}>
                                        <img
                                            src="/icons/check.svg"
                                            alt={uiMessage("setUsername")}
                                            width="16"
                                            height="16"
                                        />
                                    </button>
                                </div>
                            ) : (
                                <div id="setUsernameContainer">
                                    <p id="usernameValue" onClick={this.editUsername.bind(this)}>
                                        {this.state.userName}
                                    </p>
                                    <button
                                        id="setUsernameButton"
                                        title={uiMessage("setUsername")}
                                        onClick={this.editUsername.bind(this)}
                                    >
                                        <img
                                            src="/icons/pencil.svg"
                                            alt={uiMessage("setUsername")}
                                            width="16"
                                            height="16"
                                        />
                                    </button>
                                    <button
                                        id="copyUserID"
                                        title={uiMessage("copyPublicID")}
                                        onClick={async () =>
                                            this.props.copyToClipboard(await getHash(Config.config.userID))
                                        }
                                    >
                                        <img
                                            src="/icons/clipboard.svg"
                                            alt={uiMessage("copyPublicID")}
                                            width="16"
                                            height="16"
                                        />
                                    </button>
                                </div>
                            )}
                        </Spin>
                    </div>
                    {/* <!-- Submissions --> */}
                    {!this.state.editingUsername && (
                        <div id="sponsorTimesContributionsContainer">
                            <div className="sbContributionHeading">
                                <p className="u-mZ grey-text">{uiMessage("Submissions")}</p>
                                <ContributionEntry dismissed={this.state.contributionCalendarNewDismissed}
                                    onDismiss={() => {
                                        Config.local.contributionCalendarNewDismissed = true;
                                        this.setState({ contributionCalendarNewDismissed: true });
                                    }} />
                            </div>
                            <p id="sponsorTimesContributionsDisplay" className="u-mZ" aria-live="polite">
                                {this.state.segmentCount?.toLocaleString() ?? "—"}
                                {this.state.segmentCount === null && !this.state.usernameLoading && !this.state.firefoxNeedsConsent &&
                                    <button className="sbStatsRetry" title={uiMessage("migrationUnavailable")}
                                        onClick={() => this.loadUserInfo()}>{uiMessage("migrationRetry")}</button>}
                            </p>
                        </div>
                    )}
                </div>

                {this.state.viewCount > 0 && (
                    <p className="u-mZ sbStatsSentence">
                        {uiMessage("savedPeopleFrom")}
                        <b>{this.state.viewCount.toLocaleString()}</b>
                        &nbsp;
                        <span>{uiMessage("Segments")}</span>
                        <br />
                        <span className="sbExtraInfo">
                            (<b>{getFormattedHours(this.state.minutesSaved)}</b>
                            <span>{uiMessage("youHaveSavedTimeEnd")}</span>)
                        </span>
                    </p>
                )}
                <p
                    style={{ display: Config.config.skipCount != undefined ? "block" : "none" }}
                    className="u-mZ sbStatsSentence"
                >
                    {uiMessage("youHaveSkipped")}
                    <b>
                        &nbsp;
                        {Config.config.skipCount.toLocaleString()}
                        &nbsp;
                    </b>
                    <span>{uiMessage("Segments")}</span>
                    <span className="sbExtraInfo">
                        （<b>{getFormattedHours(Config.config.minutesSaved)}</b>）
                    </span>
                </p>
                {this.state.firefoxNeedsConsent && (
                    <div id="popupFirefoxConsent" className="sbFirefoxConsent">
                        <p className="sbFirefoxConsentText">{uiMessage("firefoxCommunityPrivacy")}</p>
                        <button
                            id="popupFirefoxEnableCommunity"
                            type="button"
                            className="sbMediumButton"
                            disabled={this.state.firefoxConsentBusy}
                            onClick={this.enableFirefoxContributions}
                        >
                            {uiMessage("firefoxEnableCommunity")}
                        </button>
                    </div>
                )}
            </div>
        );
    }
}

export default UserWork;
