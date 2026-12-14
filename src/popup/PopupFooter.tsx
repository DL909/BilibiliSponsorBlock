import { uiMessage } from "../utils/uiLocale";
import * as React from "react";
import Config from "../config";
import { showDonationLink } from "../config/configUtils";
import { dismissPopupUpdate, getPopupUpdate } from "../options/githubUpdate";
import { isFirefoxOrSafari } from "../utils/";

interface PopupFooterProps {
    copyPageLogs: () => Promise<void>;
}

interface PopupFooterState {}

function CommunityUpdateLink() {
    const [update, setUpdate] = React.useState<Awaited<ReturnType<typeof getPopupUpdate>>>(null);
    React.useEffect(() => {
        if (isFirefoxOrSafari()) return undefined;
        let active = true;
        void getPopupUpdate().then(result => { if (active) setUpdate(result); });
        return () => { active = false; };
    }, []);
    if (!update) return null;
    return (
        <div className="sbPopupUpdate">
            <a href={update.releaseUrl} target="_blank" rel="noopener noreferrer">
                {uiMessage("communityUpdateAvailable", update.tag)}
            </a>
            <button
                type="button"
                className="sbPopupUpdateDismiss"
                aria-label={uiMessage("communityUpdateDismiss")}
                title={uiMessage("communityUpdateDismiss")}
                onClick={() => {
                    dismissPopupUpdate(update.tag);
                    setUpdate(null);
                }}
            >
                ×
            </button>
        </div>
    );
}

class PopupFooter extends React.Component<PopupFooterProps, PopupFooterState> {
    render(): React.ReactNode {
        return (
            <footer id="sbFooter">
                <CommunityUpdateLink />
                <button type="button" onClick={() => chrome.runtime.sendMessage({ message: "openHelp" })}>
                    {uiMessage("help")}
                </button>
                <a className="sbWebsite" href="https://yingluom.github.io/" target="_blank" rel="noopener noreferrer">
                    {uiMessage("website")}
                </a>
                {showDonationLink() && (
                    <a className="sbFeedback" href="https://bsbc.pages.dev/f" target="_blank" rel="noopener noreferrer">
                        {uiMessage("communityFeedback")}
                    </a>
                )}
                <details className="sbFooterTools">
                    <summary>{uiMessage("moreTools")}</summary>
                    <div>
                        <a href="https://bsbc.pages.dev/s" target="_blank" rel="noopener noreferrer">
                            {uiMessage("viewLeaderboard")}
                        </a>
                        <a href="https://bsbc.pages.dev/g" target="_blank" rel="noopener noreferrer">
                            {uiMessage("projectRepo")}
                        </a>
                        <a href="https://yingluom.github.io/u/" target="_blank" rel="noopener noreferrer">
                            {uiMessage("serverStatus")}
                        </a>
                        <a href="https://yingluom.github.io/n/" target="_blank" rel="noopener noreferrer">
                            {uiMessage("nodeSpeedtestPage")}
                        </a>
                        <button
                            type="button"
                            className="sbFooterButton"
                            onClick={() => void this.props.copyPageLogs()}
                        >
                            {uiMessage("copyPageLogs")}
                        </button>
                    </div>
                </details>

                {/* if the don't show notice again variable is true, an option to disable should be available */}
                <button
                    type="button"
                    style={Config.config.dontShowNotice ? {} : { display: "none" }}
                    onClick={(e) => {
                        (e.target as HTMLElement).style.display = "none";
                        Config.config.dontShowNotice = false;
                    }}
                >
                    {uiMessage("showNotice")}
                </button>
            </footer>
        );
    }
}

export default PopupFooter;

