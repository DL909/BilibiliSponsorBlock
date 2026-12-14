import { uiMessage } from "../../utils/uiLocale";
import { Spin } from "antd";
import * as React from "react";
import Config from "../../config";
import { Message, VoteResponse } from "../../messageTypes";
import { ActionType, SegmentUUID, SponsorHideType, SponsorTime } from "../../types";
import { shortCategoryName } from "../../utils/categoryUtils";
import { getErrorMessage, getFormattedTime } from "../../utils/formating";
import { MessageInstance } from "antd/es/message/interface";

interface PopupSegmentProps {
    segment: SponsorTime;
    time: number;

    messageApi: MessageInstance;

    sendTabMessage: (data: Message, callback?) => void;
    sendTabMessageAsync: (data: Message) => Promise<unknown>;
    copyToClipboard: (text: string) => void;
}

interface PopupSegmentState {
    isVoting: boolean;
    hidden: SponsorHideType;
}

function SegmentAction({ icon, label, onClick }: { icon: string; label: string; onClick: () => void }) {
    return (
        <button type="button" className="voteButton" aria-label={label} title={label} onClick={onClick}>
            <img src={`/icons/${icon}.svg`} alt="" width="18" height="18" />
        </button>
    );
}

class PopupSegment extends React.Component<PopupSegmentProps, PopupSegmentState> {
    constructor(props: PopupSegmentProps) {
        super(props);
        this.state = {
            isVoting: false,
            hidden: props.segment.hidden,
        };
    }

    private extraInfo(): string {
        if (this.state.hidden === SponsorHideType.Downvoted) {
            //this one is downvoted
            return " (" + uiMessage("hiddenDueToDownvote") + ")";
        } else if (this.state.hidden === SponsorHideType.MinimumDuration) {
            //this one is too short
            return " (" + uiMessage("hiddenDueToDuration") + ")";
        } else if (this.state.hidden === SponsorHideType.Hidden) {
            return " (" + uiMessage("manuallyHidden") + ")";
        }
        return "";
    }

    private segmentFromToTime(): string {
        if (this.props.segment.actionType === ActionType.Full) {
            return uiMessage("full");
        } else {
            return (
                getFormattedTime(this.props.segment.segment[0], true) +
                (this.props.segment.actionType !== ActionType.Poi
                    ? " " + uiMessage("to") + " " + getFormattedTime(this.props.segment.segment[1], true)
                    : "")
            );
        }
    }

    private showSkipButton(): boolean {
        return (
            this.props.segment.actionType === ActionType.Skip ||
            this.props.segment.actionType === ActionType.Mute ||
            (this.props.segment.actionType === ActionType.Poi &&
                [SponsorHideType.Visible, SponsorHideType.Hidden].includes(this.state.hidden))
        );
    }

    private showHideButton(): boolean {
        return this.props.segment.actionType !== ActionType.Full;
    }

    startVoting() {
        this.setState({ isVoting: true });
    }
    stopVoting() {
        this.setState({ isVoting: false });
    }

    private copyUUID() {
        try {
            this.props.copyToClipboard(this.props.segment.UUID);
            this.props.messageApi.success(uiMessage("CopiedExclamation"));
        } catch (e) {
            this.props.messageApi.error(e);
        }
    }

    async vote(type: number, UUID: SegmentUUID) {
        this.startVoting();
        const response = (await this.props.sendTabMessageAsync({
            message: "submitVote",
            type: type,
            UUID: UUID,
        })) as VoteResponse;
        this.stopVoting();

        if (response != undefined) {
            if (response.successType === 1) {
                this.props.messageApi.success(uiMessage("voted"));
            } else if (response.successType === -1) {
                this.props.messageApi.error(getErrorMessage(response.statusCode, response.responseText));
            }
        }
    }

    private skipSegment(): void {
        this.props.sendTabMessage({
            message: "reskip",
            UUID: this.props.segment.UUID,
        });
    }

    private selectSegment(UUID: SegmentUUID | null): void {
        this.props.sendTabMessage({
            message: "selectSegment",
            UUID: UUID,
        });
    }

    render(): React.ReactNode {
        const UUID = this.props.segment.UUID;
        const locked = this.props.segment.locked;
        const category = this.props.segment.category;
        const segment = this.props.segment.segment;

        return (
            <Spin spinning={this.state.isVoting} delay={10}>
                <details
                    className="votingButtons"
                    data-uuid={UUID}
                    onMouseEnter={() => this.selectSegment(this.props.segment.UUID)}
                    onMouseLeave={() => this.selectSegment(null)}
                >
                    <summary
                        className={
                            "segmentSummary" +
                            (this.props.time >= segment[0]
                                ? this.props.time < segment[1]
                                    ? " segmentActive"
                                    : " segmentPassed"
                                : "")
                        }
                    >
                        <div>
                            <span
                                className="dot sponsorTimesCategoryColorCircle"
                                style={{ backgroundColor: Config.config.barTypes[category]?.color }}
                            ></span>
                            <span className="summaryLabel">{shortCategoryName(category) + this.extraInfo()}</span>
                        </div>
                        <div style={{ margin: "5px" }}>{this.segmentFromToTime()}</div>
                    </summary>

                    <div className="sbVoteButtonsContainer">
                        <SegmentAction icon="thumbs_up" label={uiMessage("upvote")} onClick={() => this.vote(1, UUID)} />
                        <SegmentAction
                            icon={locked && Config.config.isVip ? "thumbs_down_locked" : "thumbs_down"}
                            label={uiMessage("downvote")}
                            onClick={() => this.vote(0, UUID)}
                        />
                        <SegmentAction icon="clipboard" label={uiMessage("copySegmentID")} onClick={() => this.copyUUID()} />
                        {this.showHideButton() && (
                            <SegmentAction
                                icon={this.state.hidden === SponsorHideType.Hidden ? "not_visible" : "visible"}
                                label={uiMessage("hideSegment")}
                                onClick={() => {
                                    if (this.state.hidden === SponsorHideType.Hidden) {
                                        this.props.segment.hidden = SponsorHideType.Visible;
                                    } else {
                                        this.props.segment.hidden = SponsorHideType.Hidden;
                                    }
                                    this.setState({ hidden: this.props.segment.hidden });

                                    this.props.sendTabMessage({
                                        message: "hideSegment",
                                        type: this.props.segment.hidden,
                                        UUID: UUID,
                                    });
                                }}
                            />
                        )}

                        {this.showSkipButton() && (
                            <SegmentAction icon="skip" label={uiMessage("skipSegment")} onClick={() => this.skipSegment()} />
                        )}
                    </div>
                </details>
            </Spin>
        );
    }
}

export default PopupSegment;
