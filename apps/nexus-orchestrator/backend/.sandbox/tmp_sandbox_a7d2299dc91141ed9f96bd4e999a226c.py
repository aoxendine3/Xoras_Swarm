from datetime import date
from random import randint
def get_cool_picnic_location():
    # Generate a random date between June 1st and August 31st
    start_date = date(2022, 6, 1)
    end_date = date(2022, 8, 31)
    target_date = start_date + timedelta(days=randint(0, (end_date - start_date).days))
    # Pick a region that is nice during the selected month
    if target_date.month == 6 or target_date.month == 9:
        return "Palo Alto, CA"  # Great for summer and fall
    elif target_date.month in [1, 2, 3]: 
        return "Park City, UT" 
    else:     # Return a general picnic location choice for the rest of the year
        return 'Zion National Park, Utah'  # Best for all seasons