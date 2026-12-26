# Hosted ChatGPT access decision

19 December 2026 · HELIX-51 · Hold

Helix has no confirmed approval to charge requests from its hosted, multi-user member portal to each member’s ChatGPT plan. The maintainer chose to keep this integration disabled. No application was submitted or alternate billing source approved. An individual Plus subscription, an OAuth identity or an API key does not establish hosted eligibility.

## What the public preview supports

[OpenAI’s overview](https://developers.openai.com/siwc/token-sharing-open-source) describes open-source and locally hosted applications. It directs remotely hosted applications to the [interest form](https://openai.com/form/sign-in-with-chatgpt-interest/). Identity and plan usage are distinct permissions. Plan usage gives no access to the member’s existing ChatGPT conversations.

The [preview limitations](https://developers.openai.com/siwc/token-sharing-open-source/preview-limitations) specify streaming Responses requests with storage disabled, explicit input history and model-dependent inputs. HTTP continuation via previous_response_id is unavailable. Supported function calls could propose actions. Hosted connectors and file search are excluded. Google retrieval therefore needs separate authorization and enforcement by Helix. These preview constraints are planning inputs. The hosted terms may differ.

## Evidence required to enable a connection

1. An authorized Helix representative submits the interest form for the hosted portal, with its sign-in origin, per-member billing model and intended Google and project tools. Record the provider response in restricted project records, excluding credentials.
2. Obtain the hosted client registration, exact callback rules, token lifecycle, permitted member plans and workspaces, supported models and tool types, usage reporting, caps, exhausted-quota behavior, terms and data processing commitments. These remain unconfirmed.
3. Review those terms against member deletion, revocation and data-sharing decisions. Test with two approved accounts including denied consent, expired and exhausted access and independent disconnection. Verify no billing fallback or imported conversations.
4. Keep Workspace authentication as the Helix identity boundary. A ChatGPT grant cannot sign someone into Helix. Until the checks pass, expose no connected model, provider quota or subscription-backed answer.
