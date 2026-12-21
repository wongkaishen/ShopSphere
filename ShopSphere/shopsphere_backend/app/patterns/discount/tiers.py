SILVER_THRESHOLD = 500.0  # BR4
GOLD_THRESHOLD = 2000.0


def member_tier_for(lifetime_spend: float) -> str:
    """BR4: Silver from RM 500 lifetime spend, Gold from RM 2,000."""
    if lifetime_spend >= GOLD_THRESHOLD:
        return "GOLD"
    if lifetime_spend >= SILVER_THRESHOLD:
        return "SILVER"
    return "NONE"
